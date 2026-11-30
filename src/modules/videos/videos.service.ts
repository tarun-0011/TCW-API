
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { MuxVideoProvider } from './mux.provider.js';
import { ConfigService } from '@nestjs/config';
import {
  CreateWatchVideoDto,
  UpdateWatchVideoDto,
  TagProductsDto,
  ReorderTaggedProductsDto,
  PublishVideoDto,
  WatchVideoListQueryDto,
  WatchVideoSummary,
  WatchVideoDetail,
  VideoProcessingStatus,
  VideoPublicationStatus,
} from './dto/videos.dto.js';

const VIDEO_STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? 'product-media';

@Injectable()
export class WatchVideosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly muxProvider: MuxVideoProvider,
    private readonly configService: ConfigService,
  ) {}

  async listWatchVideos(
    query: WatchVideoListQueryDto,
    actorUserId: string,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (query.search) {
      where.title = { contains: query.search, mode: 'insensitive' };
    }

    if (query.processingStatus) {
      where.processingStatus = query.processingStatus;
    }

    if (query.publicationStatus) {
      where.publicationStatus = query.publicationStatus;
    }

    const [videos, total] = await this.prisma.$transaction([
      this.prisma.watchVideo.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          taggedProducts: {
            include: { product: true },
            orderBy: { displayOrder: 'asc' },
          },
        },
      }),
      this.prisma.watchVideo.count({ where }),
    ]);

    await this.audit.log({
      actorUserId,
      action: 'admin.list_watch_videos',
      entityType: 'watch_videos',
      metadata: { page, limit, total, search: query.search ?? null },
    });

    const data = videos.map((v) => ({
      id: v.id,
      title: v.title,
      description: v.description,
      thumbnailPath: v.thumbnailPath,
      processingStatus: v.processingStatus,
      publicationStatus: v.publicationStatus,
      taggedProductCount: v.taggedProducts.length,
      createdAt: v.createdAt.toISOString(),
      updatedAt: v.updatedAt.toISOString(),
    }));

    return { data, meta: { page, limit, total } };
  }

  async getWatchVideoDetail(id: string, actorUserId: string): Promise<WatchVideoDetail> {
    const video = await this.prisma.watchVideo.findUnique({
      where: { id },
      include: {
        taggedProducts: {
          include: { product: true },
          orderBy: { displayOrder: 'asc' },
        },
      },
    });

    if (!video) {
      throw new NotFoundException('Video not found');
    }

    await this.audit.log({
      actorUserId,
      targetUserId: id,
      action: 'admin.get_watch_video_detail',
      entityType: 'watch_videos',
      entityId: id,
    });

    return {
      id: video.id,
      title: video.title,
      description: video.description,
      thumbnailPath: video.thumbnailPath,
      provider: video.provider,
      providerUploadId: video.providerUploadId,
      providerAssetId: video.providerAssetId,
      playbackId: video.playbackId,
      processingStatus: video.processingStatus as VideoProcessingStatus,
      publicationStatus: video.publicationStatus as VideoPublicationStatus,
      durationSeconds: video.durationSeconds,
      publishedAt: video.publishedAt?.toISOString() ?? null,
      createdBy: video.createdBy,
      createdAt: video.createdAt.toISOString(),
      updatedAt: video.updatedAt.toISOString(),
      taggedProducts: video.taggedProducts.map((tp) => ({
        id: tp.id,
        productId: tp.productId,
        productName: tp.product.name,
        sku: tp.product.slug,
        displayOrder: tp.displayOrder,
        startTimeSeconds: tp.startTimeSeconds,
      })),
    };
  }

  async createWatchVideo(dto: CreateWatchVideoDto, actorUserId: string) {
    // Create draft video record first
    const video = await this.prisma.watchVideo.create({
      data: {
        title: dto.title,
        description: dto.description ?? null,
        provider: 'mux',
        processingStatus: 'PENDING',
        publicationStatus: 'DRAFT',
        createdBy: actorUserId,
      },
    });

    // Create Mux direct upload
    let uploadResult;
    try {
      uploadResult = await this.muxProvider.createDirectUpload({
        title: dto.title,
        playbackPolicy: dto.playbackPolicy ?? 'public',
      });
    } catch (err) {
      // Mark video as failed if Mux upload creation fails
      await this.prisma.watchVideo.update({
        where: { id: video.id },
        data: { processingStatus: 'FAILED' },
      });
      throw new BadRequestException('Failed to initiate video upload');
    }

    // Update video with Mux upload ID
    const updated = await this.prisma.watchVideo.update({
      where: { id: video.id },
      data: { providerUploadId: uploadResult.uploadId },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: video.id,
      action: 'admin.create_watch_video',
      entityType: 'watch_videos',
      entityId: video.id,
      metadata: { title: video.title, uploadId: uploadResult.uploadId },
    });

    return {
      id: updated.id,
      title: updated.title,
      status: updated.processingStatus,
      uploadUrl: uploadResult.url,
      uploadId: uploadResult.uploadId,
    };
  }

  async updateWatchVideo(
    id: string,
    dto: UpdateWatchVideoDto,
    actorUserId: string,
  ) {
    const video = await this.prisma.watchVideo.findUnique({ where: { id } });
    if (!video) {
      throw new NotFoundException('Video not found');
    }

    // Validate thumbnail path is a safe temp/thumbnails storage path
    if (dto.thumbnailPath !== undefined) {
      if (!dto.thumbnailPath || !dto.thumbnailPath.startsWith('temp/thumbnails/')) {
        throw new BadRequestException(
          'Thumbnail path must be a valid temp/thumbnails storage path',
        );
      }
      if (dto.thumbnailPath.includes('..') || dto.thumbnailPath.startsWith('/')) {
        throw new BadRequestException(
          'Invalid thumbnail path: path traversal not allowed',
        );
      }
    }

    const updated = await this.prisma.watchVideo.update({
      where: { id },
      data: {
        title: dto.title ?? video.title,
        description: dto.description ?? video.description,
        ...(dto.thumbnailPath !== undefined && {
          thumbnailPath: dto.thumbnailPath,
        }),
      },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: id,
      action: 'admin.update_watch_video',
      entityType: 'watch_videos',
      entityId: id,
      metadata: {
        title: dto.title ?? undefined,
        description: dto.description ?? undefined,
        thumbnailPath: dto.thumbnailPath ?? undefined,
      },
    });

    return {
      id: updated.id,
      title: updated.title,
      description: updated.description,
      thumbnailPath: updated.thumbnailPath,
    };
  }

  async tagProducts(
    videoId: string,
    dto: TagProductsDto,
    actorUserId: string,
  ) {
    // Verify video exists
    const video = await this.prisma.watchVideo.findUnique({ where: { id: videoId } });
    if (!video) {
      throw new NotFoundException('Video not found');
    }

    // Verify all products exist
    const products = await this.prisma.product.findMany({
      where: { id: { in: dto.productIds } },
    });
    if (products.length !== dto.productIds.length) {
      throw new NotFoundException('One or more products not found');
    }

    // Check for duplicates
    const existing = await this.prisma.watchVideoProduct.findMany({
      where: {
        videoId,
        productId: { in: dto.productIds },
      },
    });
    if (existing.length > 0) {
      throw new ConflictException('One or more products are already tagged');
    }

    // Get max display order
    const maxOrder = await this.prisma.watchVideoProduct.aggregate({
      where: { videoId },
      _max: { displayOrder: true },
    });

    // Create taggings in transaction
    await this.prisma.$transaction(
      dto.productIds.map((productId, index) =>
        this.prisma.watchVideoProduct.create({
          data: {
            videoId,
            productId,
            displayOrder: (maxOrder._max.displayOrder ?? -1) + index + 1,
          },
        }),
      ),
    );

    await this.audit.log({
      actorUserId,
      targetUserId: videoId,
      action: 'admin.tag_watch_video_products',
      entityType: 'watch_videos',
      entityId: videoId,
      metadata: { productIds: dto.productIds },
    });

    return { videoId, taggedProductCount: dto.productIds.length };
  }

  async reorderTaggedProducts(
    videoId: string,
    dto: ReorderTaggedProductsDto,
    actorUserId: string,
  ) {
    // Verify video exists
    const video = await this.prisma.watchVideo.findUnique({ where: { id: videoId } });
    if (!video) {
      throw new NotFoundException('Video not found');
    }

    // Verify all tagged products belong to this video
    const existing = await this.prisma.watchVideoProduct.findMany({
      where: { videoId },
    });
    const existingIds = new Set(existing.map((e) => e.productId));
    for (const pid of dto.productIds) {
      if (!existingIds.has(pid)) {
        throw new NotFoundException(`Product ${pid} is not tagged to this video`);
      }
    }

    // Update display orders in transaction
    await this.prisma.$transaction(
      dto.productIds.map((productId, index) =>
        this.prisma.watchVideoProduct.update({
          where: { videoId_productId: { videoId, productId } },
          data: { displayOrder: index },
        }),
      ),
    );

    await this.audit.log({
      actorUserId,
      targetUserId: videoId,
      action: 'admin.reorder_watch_video_products',
      entityType: 'watch_videos',
      entityId: videoId,
      metadata: { productIds: dto.productIds },
    });

    return { videoId, reordered: dto.productIds.length };
  }

  async removeTaggedProduct(videoId: string, productId: string, actorUserId: string) {
    const video = await this.prisma.watchVideo.findUnique({ where: { id: videoId } });
    if (!video) {
      throw new NotFoundException('Video not found');
    }

    const deleted = await this.prisma.watchVideoProduct.delete({
      where: { videoId_productId: { videoId, productId } },
    });

    if (!deleted) {
      throw new NotFoundException('Product is not tagged to this video');
    }

    await this.audit.log({
      actorUserId,
      targetUserId: videoId,
      action: 'admin.untag_watch_video_product',
      entityType: 'watch_videos',
      entityId: videoId,
      metadata: { productId },
    });

    return { videoId, productId, removed: true };
  }

  async publishWatchVideo(
    id: string,
    dto: PublishVideoDto,
    actorUserId: string,
  ) {
    const video = await this.prisma.watchVideo.findUnique({
      where: { id },
      include: { taggedProducts: true },
    });
    if (!video) {
      throw new NotFoundException('Video not found');
    }

    // Publishing rules
    if (video.processingStatus !== 'READY') {
      throw new BadRequestException(
        'Video can only be published when processing status is READY',
      );
    }

    if (!video.title) {
      throw new BadRequestException('Video title is required');
    }

    if (video.taggedProducts.length === 0) {
      throw new BadRequestException(
        'At least one product must be tagged before publishing',
      );
    }

    const updated = await this.prisma.watchVideo.update({
      where: { id },
      data: {
        publicationStatus: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: id,
      action: 'admin.publish_watch_video',
      entityType: 'watch_videos',
      entityId: id,
      metadata: { playbackPolicy: dto.playbackPolicy ?? 'public' },
    });

    return {
      id: updated.id,
      publicationStatus: updated.publicationStatus,
      publishedAt: updated.publishedAt,
    };
  }

  async archiveWatchVideo(id: string, actorUserId: string) {
    const video = await this.prisma.watchVideo.findUnique({ where: { id } });
    if (!video) {
      throw new NotFoundException('Video not found');
    }

    const updated = await this.prisma.watchVideo.update({
      where: { id },
      data: { publicationStatus: 'ARCHIVED' },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: id,
      action: 'admin.archive_watch_video',
      entityType: 'watch_videos',
      entityId: id,
    });

    return {
      id: updated.id,
      publicationStatus: updated.publicationStatus,
      archived: true,
    };
  }

  async deleteWatchVideo(id: string, actorUserId: string) {
    const video = await this.prisma.watchVideo.findUnique({ where: { id } });
    if (!video) {
      throw new NotFoundException('Video not found');
    }

    // Delete from Mux if asset exists
    if (video.providerAssetId) {
      try {
        await this.muxProvider.deleteAsset(video.providerAssetId);
      } catch {
        // Log but don't block deletion
      }
    }

    await this.prisma.watchVideo.delete({ where: { id } });

    await this.audit.log({
      actorUserId,
      targetUserId: id,
      action: 'admin.delete_watch_video',
      entityType: 'watch_videos',
      entityId: id,
    });

    return { id, deleted: true };
  }

  async getUploadUrl(
    dto: { title: string; playbackPolicy?: 'public' | 'signed' },
    actorUserId: string,
  ) {
    const uploadResult = await this.muxProvider.createDirectUpload({
      title: dto.title,
      playbackPolicy: dto.playbackPolicy ?? 'public',
    });

    await this.audit.log({
      actorUserId,
      action: 'admin.get_watch_video_upload_url',
      entityType: 'watch_videos',
      metadata: { uploadId: uploadResult.uploadId, title: dto.title },
    });

    return { uploadUrl: uploadResult.url, uploadId: uploadResult.uploadId };
  }

  async handleMuxWebhook(payload: any, actorUserId: string | null) {
    const eventType = payload.type ?? 'unknown';
    const eventId = payload.id;

    // Check for duplicate event
    if (eventId) {
      const existing = await this.prisma.videoWebhookEvent.findUnique({
        where: { eventId },
      });
      if (existing) {
        return { duplicate: true, eventId };
      }

      // Record this event
      await this.prisma.videoWebhookEvent.create({
        data: {
          eventId,
          eventType,
          payload: payload as any,
        },
      });
    }

    const data = payload.data ?? {};
    const assetId = data.id;
    const status = data.status;
    const playbackId = data.playback_ids?.[0]?.id ?? null;
    const duration = data.duration ?? null;

    // Find video by provider_asset_id
    if (assetId) {
      const video = await this.prisma.watchVideo.findFirst({
        where: { providerAssetId: assetId },
      });

      if (video) {
        const updateData: Record<string, unknown> = {};

        if (status === 'ready') {
          updateData.processingStatus = 'READY';
          updateData.providerAssetId = assetId;
          if (playbackId) updateData.playbackId = playbackId;
          if (duration) updateData.durationSeconds = Math.floor(duration);
        } else if (status === 'errored' || status === 'failed') {
          updateData.processingStatus = 'FAILED';
        } else if (status === 'processing') {
          updateData.processingStatus = 'PROCESSING';
        }

        if (Object.keys(updateData).length > 0) {
          await this.prisma.watchVideo.update({
            where: { id: video.id },
            data: updateData,
          });
        }
      }
    }

    return { processed: true, eventType, eventId };
  }

  async verifyWebhookSignature(
    signature: string,
    payload: string,
  ): Promise<boolean> {
    const signingSecret = this.configService.getOrThrow<string>(
      'MUX_WEBHOOK_SIGNING_SECRET',
    );

    // Mux uses a simple HMAC SHA256 signature
    // The signature header is the hex-encoded HMAC-SHA256 of the payload body
    const crypto = await import('crypto');
    const hmac = crypto.createHmac('sha256', signingSecret);
    hmac.update(payload);
    const expected = hmac.digest('hex');

    return signature === expected;
  }
}
