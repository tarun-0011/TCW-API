
import {
  IsOptional,
  IsString,
  IsInt,
  Min,
  MinLength,
  Max,
  MaxLength,
  IsIn,
  IsBoolean,
  IsUUID,
  IsNotEmpty,
  IsDefined,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

export const ALLOWED_MEDIA_TYPES = ['image'] as const;
export type MediaType = (typeof ALLOWED_MEDIA_TYPES)[number];

export const ALLOWED_IMAGE_FORMATS = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageFormat = (typeof ALLOWED_IMAGE_FORMATS)[number];

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

export class MediaUploadUrlDto {
  @ApiProperty({ description: 'Media type', enum: ALLOWED_MEDIA_TYPES, example: 'image' })
  @IsString()
  @IsIn(ALLOWED_MEDIA_TYPES)
  mediaType: MediaType;

  @ApiPropertyOptional({ description: 'Variant ID if variant-specific image', example: 'uuid' })
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional({ description: 'Desired file name', example: 'product-001-main.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;

  @ApiPropertyOptional({ description: 'Declared MIME type', example: 'image/jpeg' })
  @IsOptional()
  @IsString()
  @IsIn(ALLOWED_IMAGE_FORMATS)
  mimeType?: string;

  @ApiPropertyOptional({ description: 'Declared file size in bytes', example: 1048576 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_FILE_SIZE)
  fileSize?: number;
}

export class MediaUploadUrlResponse {
  @ApiProperty({ description: 'Signed upload URL (PUT the file here)' })
  uploadUrl: string;

  @ApiProperty({ description: 'Storage path where file will be stored' })
  storagePath: string;

  @ApiProperty({ description: 'URL expires at (ISO string)' })
  expiresAt: string;
}

export class RegisterMediaDto {
  @ApiProperty({ description: 'Storage path returned from upload-url endpoint' })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  storagePath: string;

  @ApiProperty({ description: 'Media type', enum: ALLOWED_MEDIA_TYPES, example: 'image' })
  @IsString()
  @IsIn(ALLOWED_MEDIA_TYPES)
  mediaType: MediaType;

  @ApiPropertyOptional({ description: 'Variant ID if variant-specific image' })
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional({ description: 'Display order', default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @ApiPropertyOptional({ description: 'Mark as primary image', default: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  isPrimary?: boolean;
}

export class ReorderMediaDto {
  @ApiProperty({ description: 'Media items with new display orders' })
  items: Array<{
    mediaId: string;
    displayOrder: number;
  }>;
}

export class MediaResponse {
  @ApiProperty({ description: 'Media ID' })
  id: string;

  @ApiProperty({ description: 'Product ID' })
  productId: string;

  @ApiPropertyOptional({ description: 'Variant ID' })
  variantId: string | null;

  @ApiProperty({ description: 'Storage path' })
  storagePath: string;

  @ApiProperty({ description: 'Media type' })
  mediaType: string;

  @ApiProperty({ description: 'Display order' })
  displayOrder: number;

  @ApiProperty({ description: 'Is primary' })
  isPrimary: boolean;

  @ApiProperty({ description: 'Public URL' })
  url: string;

  @ApiProperty({ description: 'Created at' })
  createdAt: Date;
}

export class ThumbnailUploadUrlDto {
  @ApiProperty({ description: 'Media type', enum: ALLOWED_MEDIA_TYPES, example: 'image' })
  @IsString()
  @IsIn(ALLOWED_MEDIA_TYPES)
  mediaType: MediaType;

  @ApiProperty({ description: 'Desired file name', example: 'thumbnail-1234567890.jpg' })
  @IsString()
  @IsDefined()
  @IsNotEmpty()
  @Min(1)
  @MaxLength(255)
  fileName: string;
}

export class ThumbnailUploadUrlResponse {
  @ApiProperty({ description: 'Signed upload URL (PUT the file here)' })
  uploadUrl: string;

  @ApiProperty({ description: 'Storage path where file will be stored' })
  storagePath: string;

  @ApiProperty({ description: 'URL expires at (ISO string)' })
  expiresAt: string;
}

export class RegisterThumbnailDto {
  @ApiProperty({ description: 'Storage path returned from upload-url endpoint' })
  @IsString()
  @Min(1)
  @MaxLength(500)
  storagePath: string;

  @ApiProperty({ description: 'Media type', enum: ALLOWED_MEDIA_TYPES, example: 'image' })
  @IsString()
  @IsIn(ALLOWED_MEDIA_TYPES)
  mediaType: MediaType;
}

export class RegisterThumbnailResponse {
  @ApiProperty({ description: 'Storage path' })
  storagePath: string;

  @ApiProperty({ description: 'Media type' })
  mediaType: string;

  @ApiProperty({ description: 'Public URL' })
  url: string;
}
