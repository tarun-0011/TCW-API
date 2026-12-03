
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
import { ProductsService } from './products.service.js';
import {
  ProductListQueryDto,
  CreateProductDto,
  UpdateProductDto,
  ChangeProductStatusDto,
  CreateVariantDto,
  UpdateVariantDto,
} from './dto/products.dto.js';
import { UuidValidationPipe } from '../../common/pipes/uuid-validation.pipe.js';

import type { AuthenticatedUser } from '../identity/auth/supabase-jwt.verifier.js';

@ApiTags('admin-products')
@ApiBearerAuth('supabase-access-token')
@UseGuards(ThrottlerGuard)
@Controller('admin/products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'List/search products (ADMIN)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, enum: ['DRAFT', 'ACTIVE', 'ARCHIVED'] })
  @ApiQuery({ name: 'category', required: false, type: String })
  @ApiQuery({ name: 'categoryId', required: false, type: String })
  @ApiQuery({ name: 'subcategoryId', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Paginated product list' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async listProducts(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ProductListQueryDto,
  ) {
    return this.productsService.listProducts(query, user.id);
  }

  @Post()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Create saree product with default inventory (ADMIN)' })
  @ApiBody({ type: CreateProductDto })
  @ApiResponse({ status: 201, description: 'Product created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 409, description: 'Duplicate slug' })
  async createProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateProductDto,
  ) {
    return this.productsService.createProduct(dto, user.id);
  }

  @Get(':id')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get product details with variants and media (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: 200, description: 'Product details' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async getProductDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
  ) {
    return this.productsService.getProductDetail(id, user.id);
  }

  @Patch(':id')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Update saree product details (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: UpdateProductDto })
  @ApiResponse({ status: 200, description: 'Product updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  @ApiResponse({ status: 409, description: 'Duplicate slug' })
  async updateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.updateProduct(id, dto, user.id);
  }

  @Patch(':id/status')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Change product status (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: ChangeProductStatusDto })
  @ApiResponse({ status: 200, description: 'Status changed' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async changeProductStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Body() dto: ChangeProductStatusDto,
  ) {
    return this.productsService.changeProductStatus(id, dto, user.id);
  }

  @Post(':id/variants')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Add a variant to a product (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: CreateVariantDto })
  @ApiResponse({ status: 201, description: 'Variant created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  @ApiResponse({ status: 409, description: 'Duplicate SKU' })
  async addVariant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Body() dto: CreateVariantDto,
  ) {
    return this.productsService.addVariant(id, dto, user.id);
  }

  @Patch(':id/variants/:variantId')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Update a variant (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiParam({ name: 'variantId', type: String })
  @ApiBody({ type: UpdateVariantDto })
  @ApiResponse({ status: 200, description: 'Variant updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Variant not found' })
  @ApiResponse({ status: 409, description: 'Duplicate SKU' })
  async updateVariant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Param('variantId', new UuidValidationPipe()) variantId: string,
    @Body() dto: UpdateVariantDto,
  ) {
    return this.productsService.updateVariant(id, variantId, dto, user.id);
  }

  @Delete(':id/variants/:variantId')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Deactivate a variant (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiParam({ name: 'variantId', type: String })
  @ApiResponse({ status: 200, description: 'Variant deactivated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Variant not found' })
  async deactivateVariant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Param('variantId', new UuidValidationPipe()) variantId: string,
  ) {
    return this.productsService.deactivateVariant(id, variantId, user.id);
  }
}
