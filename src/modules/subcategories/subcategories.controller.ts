import {
  Controller,
  Get,
  Post,
  Patch,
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
import { SubcategoriesService } from './subcategories.service.js';
import {
  SubcategoryListQueryDto,
  CreateSubcategoryDto,
  UpdateSubcategoryDto,
} from './dto/subcategories.dto.js';
import { UuidValidationPipe } from '../../common/pipes/uuid-validation.pipe.js';

import type { AuthenticatedUser } from '../identity/auth/supabase-jwt.verifier.js';

@ApiTags('admin-subcategories')
@ApiBearerAuth('supabase-access-token')
@UseGuards(ThrottlerGuard)
@Controller('admin/subcategories')
export class SubcategoriesController {
  constructor(private readonly subcategoriesService: SubcategoriesService) {}

  @Get()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'List subcategories (ADMIN)' })
  @ApiQuery({ name: 'categoryId', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiResponse({ status: 200, description: 'Paginated subcategory list' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async listSubcategories(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SubcategoryListQueryDto,
  ) {
    return this.subcategoriesService.listSubcategories(query, user.id);
  }

  @Post()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Create a subcategory (ADMIN)' })
  @ApiBody({ type: CreateSubcategoryDto })
  @ApiResponse({ status: 201, description: 'Subcategory created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Parent category not found' })
  @ApiResponse({ status: 409, description: 'Duplicate slug within category' })
  async createSubcategory(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSubcategoryDto,
  ) {
    return this.subcategoriesService.createSubcategory(dto, user.id);
  }

  @Patch(':id')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Update a subcategory (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: UpdateSubcategoryDto })
  @ApiResponse({ status: 200, description: 'Subcategory updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Subcategory or parent category not found' })
  @ApiResponse({ status: 409, description: 'Duplicate slug within category' })
  async updateSubcategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Body() dto: UpdateSubcategoryDto,
  ) {
    return this.subcategoriesService.updateSubcategory(id, dto, user.id);
  }

  @Delete(':id')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Deactivate a subcategory (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: 200, description: 'Subcategory deactivated' })
  @ApiResponse({ status: 400, description: 'Subcategory has associated products' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Subcategory not found' })
  async deactivateSubcategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
  ) {
    return this.subcategoriesService.deactivateSubcategory(id, user.id);
  }
}
