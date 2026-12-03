
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { createClient } from '@supabase/supabase-js';
import {
  ALLOWED_IMAGE_FORMATS,
  MAX_FILE_SIZE,
  MediaUploadUrlDto,
  MediaUploadUrlResponse,
  RegisterMediaDto,
  ReorderMediaDto,
  MediaResponse,
  ThumbnailUploadUrlDto,
  ThumbnailUploadUrlResponse,
  RegisterThumbnailDto,
  RegisterThumbnailResponse,
  ImageFormat,
} from './dto/media.dto.js';

const STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? 'product-media';

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new BadRequestException('Supabase storage is not configured');
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false },
  });
}

function validateStoragePath(storagePath: string): void {
  if (!storagePath || storagePath.length === 0) {
    throw new BadRequestException('Storage path is required');
  }
  // Prevent path traversal
  if (storagePath.includes('..')) {
    throw new BadRequestException('Invalid storage path: path traversal not allowed');
  }
  // Prevent absolute paths
  if (storagePath.startsWith('/')) {
    throw new BadRequestException('Invalid storage path: absolute paths not allowed');
  }
  // Prevent null bytes
  if (storagePath.includes('\0')) {
    throw new BadRequestException('Invalid storage path: null bytes not allowed');
  }
}

function generateStoragePath(
  productId: string,
  dto: MediaUploadUrlDto,
): string {
  const safeFileName = (dto.fileName ?? 'upload')
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]/g, '_')
    .replace(/_{2,}/g, '_');
  const variantSegment = dto.variantId ? `variants/${dto.variantId}` : 'products';
  return `products/${productId}/${variantSegment}/${safeFileName}`;
}

function generateThumbnailStoragePath(dto: ThumbnailUploadUrlDto): string {
  const safeFileName = dto.fileName
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]/g, '_')
    .replace(/_{2,}/g, '_');
  return `temp/thumbnails/${randomUUID()}/${safeFileName}`;
}

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getUploadUrl(
    productId: string,
    dto: MediaUploadUrlDto,
    actorUserId: string,
  ): Promise<MediaUploadUrlResponse> {
    // Verify product exists
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // If variantId provided, verify it belongs to this product
    if (dto.variantId) {
      const variant = await this.prisma.productVariant.findUnique({
        where: { id: dto.variantId },
      });
      if (!variant || variant.productId !== productId) {
        throw new ForbiddenException('Variant does not belong to this product');
      }
    }

    // Validate declared MIME type against allowed image formats
    if (dto.mimeType && !ALLOWED_IMAGE_FORMATS.includes(dto.mimeType as ImageFormat)) {
      throw new BadRequestException(
        `Unsupported media type '${dto.mimeType}'. Allowed: ${ALLOWED_IMAGE_FORMATS.join(', ')}`,
      );
    }

    // Validate declared file size against the backend limit
    if (dto.fileSize !== undefined && dto.fileSize > MAX_FILE_SIZE) {
      throw new BadRequestException(
        `File size exceeds the maximum of ${MAX_FILE_SIZE} bytes`,
      );
    }

    const storagePath = generateStoragePath(productId, dto);
    validateStoragePath(storagePath);

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUploadUrl(storagePath);

    if (error || !data?.signedUrl) {
      throw new BadRequestException(
        `Failed to generate upload URL: ${error?.message ?? 'unknown error'}`,
      );
    }

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString(); // 5 minutes

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.generate_media_upload_url',
      entityType: 'products',
      entityId: productId,
      metadata: { storagePath, mediaType: dto.mediaType, variantId: dto.variantId ?? null },
    });

    return {
      uploadUrl: data.signedUrl,
      storagePath,
      expiresAt,
    };
  }

  async registerMedia(
    productId: string,
    dto: RegisterMediaDto,
    actorUserId: string,
  ): Promise<MediaResponse> {
    // Verify product exists
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Validate storage path
    validateStoragePath(dto.storagePath);

    // If variantId provided, verify it belongs to this product
    if (dto.variantId) {
      const variant = await this.prisma.productVariant.findUnique({
        where: { id: dto.variantId },
      });
      if (!variant || variant.productId !== productId) {
        throw new ForbiddenException('Variant does not belong to this product');
      }
    }

    // Verify the file exists in storage and read its actual metadata
    const supabase = getSupabaseAdmin();
    const fileName = dto.storagePath.split('/').pop() ?? '';
    const folderPath = dto.storagePath.split('/').slice(0, -1).join('/');

    const { data: fileInfo, error: statError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .list(folderPath, { search: fileName });

    if (statError || !fileInfo?.find((f) => f.name === fileName)) {
      throw new BadRequestException(
        'Uploaded file not found in storage. It may not have finished uploading.',
      );
    }

    const fileRecord = fileInfo.find((f) => f.name === fileName);
    const actualMimeType = fileRecord?.metadata?.mimetype as string | undefined;
    const actualSize = fileRecord?.metadata?.size as number | undefined;

    // Validate actual MIME type against allowed image formats (do not trust client-declared type)
    if (actualMimeType && !ALLOWED_IMAGE_FORMATS.includes(actualMimeType as ImageFormat)) {
      await supabase.storage.from(STORAGE_BUCKET).remove([dto.storagePath]).catch(() => {
        // Cleanup failure must not hide the original validation error
      });
      throw new BadRequestException(
        `Unsupported media type '${actualMimeType}'. Allowed: ${ALLOWED_IMAGE_FORMATS.join(', ')}`,
      );
    }

    // Validate actual file size against the backend limit (do not trust client-declared size)
    if (actualSize !== undefined && actualSize > MAX_FILE_SIZE) {
      await supabase.storage.from(STORAGE_BUCKET).remove([dto.storagePath]).catch(() => {
        // Cleanup failure must not hide the original validation error
      });
      throw new BadRequestException(
        `File size exceeds the maximum of ${MAX_FILE_SIZE} bytes`,
      );
    }

    // Handle primary image: if setting as primary, unset others first
    if (dto.isPrimary) {
      await this.prisma.productMedia.updateMany({
        where: { productId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    // Determine display order
    const displayOrder = dto.displayOrder ?? 0;

    let media;
    try {
      media = await this.prisma.productMedia.create({
        data: {
          productId,
          variantId: dto.variantId ?? null,
          storagePath: dto.storagePath,
          mediaType: dto.mediaType,
          displayOrder,
          isPrimary: dto.isPrimary ?? false,
        },
      });
    } catch (err) {
      // Registration failed: remove the orphaned storage object
      await supabase.storage.from(STORAGE_BUCKET).remove([dto.storagePath]).catch(() => {
        // Cleanup failure must not hide the original registration error
      });
      throw err;
    }

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.register_media',
      entityType: 'product_media',
      entityId: media.id,
      metadata: {
        productId,
        storagePath: dto.storagePath,
        mediaType: dto.mediaType,
        variantId: dto.variantId ?? null,
        isPrimary: dto.isPrimary ?? false,
      },
    });

    return this.mapMediaResponse(media);
  }

  async reorderMedia(
    productId: string,
    dto: ReorderMediaDto,
    actorUserId: string,
  ): Promise<MediaResponse[]> {
    // Verify all media items belong to this product
    const mediaIds = dto.items.map((i) => i.mediaId);
    const existing = await this.prisma.productMedia.findMany({
      where: { id: { in: mediaIds }, productId },
    });
    if (existing.length !== mediaIds.length) {
      throw new NotFoundException('One or more media items not found for this product');
    }

    // Update display orders in a transaction
    await this.prisma.$transaction(
      dto.items.map((item) =>
        this.prisma.productMedia.update({
          where: { id: item.mediaId },
          data: { displayOrder: item.displayOrder },
        }),
      ),
    );

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.reorder_media',
      entityType: 'products',
      entityId: productId,
      metadata: { mediaIds, displayOrders: dto.items.map((i) => i.displayOrder) },
    });

    const updated = await this.prisma.productMedia.findMany({
      where: { productId },
      orderBy: { displayOrder: 'asc' },
    });

    return updated.map((m) => this.mapMediaResponse(m));
  }

  async setPrimaryMedia(
    productId: string,
    mediaId: string,
    actorUserId: string,
  ): Promise<MediaResponse> {
    // Verify media belongs to this product
    const media = await this.prisma.productMedia.findFirst({
      where: { id: mediaId, productId },
    });
    if (!media) {
      throw new NotFoundException('Media not found for this product');
    }

    // Unset all primary flags for this product
    await this.prisma.productMedia.updateMany({
      where: { productId, isPrimary: true },
      data: { isPrimary: false },
    });

    // Set this one as primary
    const updated = await this.prisma.productMedia.update({
      where: { id: mediaId },
      data: { isPrimary: true },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.set_primary_media',
      entityType: 'product_media',
      entityId: mediaId,
      metadata: { productId, mediaId },
    });

    return this.mapMediaResponse(updated);
  }

  async deleteMedia(
    productId: string,
    mediaId: string,
    actorUserId: string,
  ): Promise<{ deleted: boolean }> {
    // Verify media belongs to this product
    const media = await this.prisma.productMedia.findFirst({
      where: { id: mediaId, productId },
    });
    if (!media) {
      throw new NotFoundException('Media not found for this product');
    }

    const wasPrimary = media.isPrimary;

    // Delete from database and promote a replacement primary atomically
    await this.prisma.$transaction(async (tx) => {
      await tx.productMedia.delete({ where: { id: mediaId } });

      if (wasPrimary) {
        const replacement = await tx.productMedia.findFirst({
          where: { productId },
          orderBy: { displayOrder: 'asc' },
        });
        if (replacement) {
          await tx.productMedia.update({
            where: { id: replacement.id },
            data: { isPrimary: true },
          });
        }
      }
    });

    // Delete from storage (best effort; failure must not hide the successful DB deletion)
    const supabase = getSupabaseAdmin();
    await supabase.storage.from(STORAGE_BUCKET).remove([media.storagePath]).catch(() => {
      // Storage deletion failure is logged by the caller layer; do not mask DB success.
    });

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.delete_media',
      entityType: 'product_media',
      entityId: mediaId,
      metadata: { productId, storagePath: media.storagePath, wasPrimary },
    });

    return { deleted: true };
  }

  async listMedia(productId: string, actorUserId: string): Promise<MediaResponse[]> {
    // Verify product exists
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const media = await this.prisma.productMedia.findMany({
      where: { productId },
      orderBy: { displayOrder: 'asc' },
    });

    return media.map((m) => this.mapMediaResponse(m));
  }

  async getThumbnailUploadUrl(
    dto: ThumbnailUploadUrlDto,
    actorUserId: string,
  ): Promise<ThumbnailUploadUrlResponse> {
    if (!dto.fileName) {
      throw new BadRequestException('File name is required');
    }

    const storagePath = generateThumbnailStoragePath(dto);
    validateStoragePath(storagePath);

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUploadUrl(storagePath);

    if (error || !data?.signedUrl) {
      throw new BadRequestException(
        `Failed to generate thumbnail upload URL: ${error?.message ?? 'unknown error'}`,
      );
    }

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString(); // 5 minutes

    await this.audit.log({
      actorUserId,
      action: 'admin.generate_thumbnail_upload_url',
      entityType: 'temp_thumbnails',
      metadata: { storagePath, mediaType: dto.mediaType, fileName: dto.fileName },
    });

    return {
      uploadUrl: data.signedUrl,
      storagePath,
      expiresAt,
    };
  }

  async registerThumbnail(
    dto: RegisterThumbnailDto,
    actorUserId: string,
  ): Promise<RegisterThumbnailResponse> {
    // Validate storage path
    validateStoragePath(dto.storagePath);

    // Verify the file exists in storage
    const supabase = getSupabaseAdmin();
    const pathParts = dto.storagePath.split('/');
    const fileName = pathParts.pop() ?? '';
    const folderPath = pathParts.join('/');

    const { data: fileInfo, error: statError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .list(folderPath, { search: fileName });

    if (statError || !fileInfo?.find((f) => f.name === fileName)) {
      throw new BadRequestException(
        'Uploaded file not found in storage. It may not have finished uploading.',
      );
    }

    const supabaseUrl = process.env.SUPABASE_URL ?? '';
    const url = `${supabaseUrl}/storage/v1/object/public/${STORAGE_BUCKET}/${dto.storagePath}`;

    await this.audit.log({
      actorUserId,
      action: 'admin.register_thumbnail',
      entityType: 'temp_thumbnails',
      metadata: {
        storagePath: dto.storagePath,
        mediaType: dto.mediaType,
        url,
      },
    });

    return {
      storagePath: dto.storagePath,
      mediaType: dto.mediaType,
      url,
    };
  }

  private mapMediaResponse(media: {
    id: string;
    productId: string;
    variantId: string | null;
    storagePath: string;
    mediaType: string;
    displayOrder: number;
    isPrimary: boolean;
    createdAt: Date;
  }): MediaResponse {
    const supabaseUrl = process.env.SUPABASE_URL ?? '';
    const url = `${supabaseUrl}/storage/v1/object/public/${STORAGE_BUCKET}/${media.storagePath}`;

    return {
      id: media.id,
      productId: media.productId,
      variantId: media.variantId,
      storagePath: media.storagePath,
      mediaType: media.mediaType,
      displayOrder: media.displayOrder,
      isPrimary: media.isPrimary,
      url,
      createdAt: media.createdAt,
    };
  }
}
