
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';

import { AuthGuard } from '../identity/auth/auth.guard.js';
import { ActiveAccountGuard } from '../identity/auth/active-account.guard.js';
import { RolesGuard } from '../identity/auth/roles.guard.js';
import { Roles } from '../identity/auth/roles.decorator.js';
import { CurrentUser } from '../identity/auth/current-user.decorator.js';
import { MediaService } from './media.service.js';
import {
  MediaUploadUrlDto,
  RegisterMediaDto,
  ReorderMediaDto,
  ThumbnailUploadUrlDto,
  RegisterThumbnailDto,
} from './dto/media.dto.js';
import { UuidValidationPipe } from '../../common/pipes/uuid-validation.pipe.js';

import type { AuthenticatedUser } from '../identity/auth/supabase-jwt.verifier.js';

@ApiTags('admin-media')
@ApiBearerAuth('supabase-access-token')
@UseGuards(ThrottlerGuard)
@Controller('admin/products/:productId/media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('upload-url')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Generate signed upload URL for product media (ADMIN)' })
  @ApiParam({ name: 'productId', type: String })
  @ApiBody({ type: MediaUploadUrlDto })
  @ApiResponse({ status: 200, description: 'Upload URL generated' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async getUploadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', new UuidValidationPipe()) productId: string,
    @Body() dto: MediaUploadUrlDto,
  ) {
    return this.mediaService.getUploadUrl(productId, dto, user.id);
  }

  @Post()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Register uploaded media metadata (ADMIN)' })
  @ApiParam({ name: 'productId', type: String })
  @ApiBody({ type: RegisterMediaDto })
  @ApiResponse({ status: 201, description: 'Media registered' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async registerMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', new UuidValidationPipe()) productId: string,
    @Body() dto: RegisterMediaDto,
  ) {
    return this.mediaService.registerMedia(productId, dto, user.id);
  }

  @Get()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'List media for a product (ADMIN)' })
  @ApiParam({ name: 'productId', type: String })
  @ApiResponse({ status: 200, description: 'Media list' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async listMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', new UuidValidationPipe()) productId: string,
  ) {
    return this.mediaService.listMedia(productId, user.id);
  }

  @Patch('reorder')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Reorder product media (ADMIN)' })
  @ApiParam({ name: 'productId', type: String })
  @ApiBody({ type: ReorderMediaDto })
  @ApiResponse({ status: 200, description: 'Media reordered' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Media not found' })
  async reorderMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', new UuidValidationPipe()) productId: string,
    @Body() dto: ReorderMediaDto,
  ) {
    return this.mediaService.reorderMedia(productId, dto, user.id);
  }

  @Patch(':mediaId/primary')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Mark media as primary image (ADMIN)' })
  @ApiParam({ name: 'productId', type: String })
  @ApiParam({ name: 'mediaId', type: String })
  @ApiResponse({ status: 200, description: 'Primary media set' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Media not found' })
  async setPrimaryMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', new UuidValidationPipe()) productId: string,
    @Param('mediaId', new UuidValidationPipe()) mediaId: string,
  ) {
    return this.mediaService.setPrimaryMedia(productId, mediaId, user.id);
  }

  @Delete(':mediaId')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Delete product media (ADMIN)' })
  @ApiParam({ name: 'productId', type: String })
  @ApiParam({ name: 'mediaId', type: String })
  @ApiResponse({ status: 200, description: 'Media deleted' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Media not found' })
  async deleteMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', new UuidValidationPipe()) productId: string,
    @Param('mediaId', new UuidValidationPipe()) mediaId: string,
  ) {
    return this.mediaService.deleteMedia(productId, mediaId, user.id);
  }
}

@ApiTags('admin-media')
@ApiBearerAuth('supabase-access-token')
@UseGuards(ThrottlerGuard)
@Controller('admin/products/temp/thumbnail')
export class TempThumbnailController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('upload-url')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @HttpCode(200)
  @ApiOperation({ summary: 'Generate signed upload URL for a temporary video thumbnail (ADMIN)' })
  @ApiBody({ type: ThumbnailUploadUrlDto })
  @ApiResponse({ status: 200, description: 'Thumbnail upload URL generated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async getThumbnailUploadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ThumbnailUploadUrlDto,
  ) {
    return this.mediaService.getThumbnailUploadUrl(dto, user.id);
  }

  @Post()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @HttpCode(201)
  @ApiOperation({ summary: 'Register an uploaded temporary video thumbnail (ADMIN)' })
  @ApiBody({ type: RegisterThumbnailDto })
  @ApiResponse({ status: 201, description: 'Thumbnail registered' })
  @ApiResponse({ status: 400, description: 'Validation error or file not found' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async registerThumbnail(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterThumbnailDto,
  ) {
    return this.mediaService.registerThumbnail(dto, user.id);
  }
}
