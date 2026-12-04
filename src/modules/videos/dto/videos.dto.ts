
import {
  IsOptional,
  IsString,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsIn,
  IsBoolean,
  IsUUID,
  IsArray,
  ValidateNested,
  Matches,
  IsNotEmpty,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

export const VIDEO_PROCESSING_STATUSES = ['PENDING', 'PROCESSING', 'READY', 'FAILED'] as const;
export type VideoProcessingStatus = (typeof VIDEO_PROCESSING_STATUSES)[number];

export const VIDEO_PUBLICATION_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type VideoPublicationStatus = (typeof VIDEO_PUBLICATION_STATUSES)[number];

export class WatchVideoListQueryDto {
  @ApiPropertyOptional({ description: 'Page number', default: 1, minimum: 1, type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Items per page', default: 20, minimum: 1, maximum: 100, type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ description: 'Search by video title', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by processing status', enum: VIDEO_PROCESSING_STATUSES })
  @IsOptional()
  @IsString()
  @IsIn(VIDEO_PROCESSING_STATUSES)
  processingStatus?: VideoProcessingStatus;

  @ApiPropertyOptional({ description: 'Filter by publication status', enum: VIDEO_PUBLICATION_STATUSES })
  @IsOptional()
  @IsString()
  @IsIn(VIDEO_PUBLICATION_STATUSES)
  publicationStatus?: VideoPublicationStatus;
}

export class CreateWatchVideoDto {
  @ApiProperty({ description: 'Video title', example: 'Summer Collection Lookbook' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({ description: 'Video description', maxLength: 5000 })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ description: 'Playback policy', enum: ['public', 'signed'], default: 'public' })
  @IsOptional()
  @IsString()
  @IsIn(['public', 'signed'])
  playbackPolicy?: 'public' | 'signed';
}

export class UpdateWatchVideoDto {
  @ApiPropertyOptional({ description: 'Video title', maxLength: 200 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ description: 'Video description', maxLength: 5000 })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({
    description: 'Video thumbnail storage path (must be a temp/thumbnails path)',
    example: 'temp/thumbnails/abc123/thumbnail-1234567890.jpg',
  })
  @IsOptional()
  @IsString()
  @Matches(/^temp\/thumbnails\/[^/]+\/[^/]+$/, {
    message:
      'Thumbnail path must be a valid temp/thumbnails storage path (e.g. temp/thumbnails/<uuid>/<filename>)',
  })
  thumbnailPath?: string;
}

export class TagProductsDto {
  @ApiProperty({ description: 'Product IDs to tag', type: [String] })
  @IsArray()
  @IsUUID('4', { each: true })
  productIds: string[];
}

export class ReorderTaggedProductsDto {
  @ApiProperty({ description: 'Product IDs in desired order', type: [String] })
  @IsArray()
  @IsUUID('4', { each: true })
  productIds: string[];
}

export class PublishVideoDto {
  @ApiPropertyOptional({ description: 'Playback policy', enum: ['public', 'signed'], default: 'public' })
  @IsOptional()
  @IsString()
  @IsIn(['public', 'signed'])
  playbackPolicy?: 'public' | 'signed';
}

export interface WatchVideoSummary {
  id: string;
  title: string;
  description: string | null;
  thumbnailPath: string | null;
  processingStatus: VideoProcessingStatus;
  publicationStatus: VideoPublicationStatus;
  taggedProductCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WatchVideoDetail {
  id: string;
  title: string;
  description: string | null;
  thumbnailPath: string | null;
  provider: string;
  providerUploadId: string | null;
  providerAssetId: string | null;
  playbackId: string | null;
  processingStatus: VideoProcessingStatus;
  publicationStatus: VideoPublicationStatus;
  durationSeconds: number | null;
  publishedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  taggedProducts: Array<{
    id: string;
    productId: string;
    productName: string;
    sku: string;
    displayOrder: number;
    startTimeSeconds: number | null;
  }>;
}
