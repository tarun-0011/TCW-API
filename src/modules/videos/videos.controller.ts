
import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBody,
  ApiQuery,
} from '@nestjs/swagger';

import { AuthGuard } from '../identity/auth/auth.guard.js';
import { ActiveAccountGuard } from '../identity/auth/active-account.guard.js';
import { RolesGuard } from '../identity/auth/roles.guard.js';
import { Roles } from '../identity/auth/roles.decorator.js';
import { CurrentUser } from '../identity/auth/current-user.decorator.js';
import { WatchVideosService } from './videos.service.js';
import {
  WatchVideoListQueryDto,
  CreateWatchVideoDto,
  UpdateWatchVideoDto,
  TagProductsDto,
  ReorderTaggedProductsDto,
  PublishVideoDto,
} from './dto/videos.dto.js';
import { UuidValidationPipe } from '../../common/pipes/uuid-validation.pipe.js';

import type { AuthenticatedUser } from '../identity/auth/supabase-jwt.verifier.js';

@ApiTags('admin-watch-videos')
@ApiBearerAuth('supabase-access-token')
@UseGuards(ThrottlerGuard)
@Controller('api/v1/admin/watch-videos')
export class WatchVideosController {
  constructor(private readonly videosService: WatchVideosService) {}

  @Get()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'List watch & shop videos (ADMIN)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'processingStatus', required: false, enum: ['PENDING', 'PROCESSING', 'READY', 'FAILED'] })
  @ApiQuery({ name: 'publicationStatus', required: false, enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] })
  @ApiResponse({ status: 200, description: 'Paginated video list' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async listWatchVideos(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: WatchVideoListQueryDto,
  ) {
    return this.videosService.listWatchVideos(query, user.id);
  }

  @Post()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Create a draft video and get Mux upload URL (ADMIN)' })
  @ApiBody({ type: CreateWatchVideoDto })
  @ApiResponse({ status: 201, description: 'Video created, upload URL returned' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async createWatchVideo(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateWatchVideoDto,
  ) {
    return this.videosService.createWatchVideo(dto, user.id);
  }

  @Get(':id')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get video details with tagged products (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: 200, description: 'Video details' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Video not found' })
  async getWatchVideoDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
  ) {
    return this.videosService.getWatchVideoDetail(id, user.id);
  }

  @Patch(':id')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Update video metadata (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: UpdateWatchVideoDto })
  @ApiResponse({ status: 200, description: 'Video updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Video not found' })
  async updateWatchVideo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Body() dto: UpdateWatchVideoDto,
  ) {
    return this.videosService.updateWatchVideo(id, dto, user.id);
  }

  @Post(':id/products')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Tag products to a video (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: TagProductsDto })
  @ApiResponse({ status: 200, description: 'Products tagged' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Video not found' })
  @ApiResponse({ status: 409, description: 'Duplicate product tag' })
  async tagProducts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Body() dto: TagProductsDto,
  ) {
    return this.videosService.tagProducts(id, dto, user.id);
  }

  @Put(':id/products')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Reorder tagged products (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: ReorderTaggedProductsDto })
  @ApiResponse({ status: 200, description: 'Products reordered' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Video not found' })
  async reorderTaggedProducts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Body() dto: ReorderTaggedProductsDto,
  ) {
    return this.videosService.reorderTaggedProducts(id, dto, user.id);
  }

  @Delete(':id/products/:productId')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Remove a tagged product from a video (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiParam({ name: 'productId', type: String })
  @ApiResponse({ status: 200, description: 'Product untagged' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Video or tag not found' })
  async removeTaggedProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Param('productId', new UuidValidationPipe()) productId: string,
  ) {
    return this.videosService.removeTaggedProduct(id, productId, user.id);
  }

  @Post(':id/publish')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Publish a video (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: PublishVideoDto })
  @ApiResponse({ status: 200, description: 'Video published' })
  @ApiResponse({ status: 400, description: 'Publishing rules not met' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Video not found' })
  async publishWatchVideo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Body() dto: PublishVideoDto,
  ) {
    return this.videosService.publishWatchVideo(id, dto, user.id);
  }

  @Post(':id/archive')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Archive a video (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: 200, description: 'Video archived' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Video not found' })
  async archiveWatchVideo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
  ) {
    return this.videosService.archiveWatchVideo(id, user.id);
  }

  @Delete(':id')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Delete a video (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: 200, description: 'Video deleted' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Video not found' })
  async deleteWatchVideo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
  ) {
    return this.videosService.deleteWatchVideo(id, user.id);
  }

  @Post('upload-url')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get Mux direct upload URL (ADMIN)' })
  @ApiBody({ type: CreateWatchVideoDto })
  @ApiResponse({ status: 200, description: 'Upload URL returned' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async getUploadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateWatchVideoDto,
  ) {
    return this.videosService.getUploadUrl(
      { title: dto.title, playbackPolicy: dto.playbackPolicy },
      user.id,
    );
  }
}
