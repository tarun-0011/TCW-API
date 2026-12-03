
import {
  Controller,
  Get,
  Post,
  Query,
  Param,
  Body,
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
  ApiPropertyOptional,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min, Max, IsOptional } from 'class-validator';

import { AuthGuard } from '../identity/auth/auth.guard.js';
import { ActiveAccountGuard } from '../identity/auth/active-account.guard.js';
import { RolesGuard } from '../identity/auth/roles.guard.js';
import { Roles } from '../identity/auth/roles.decorator.js';
import { CurrentUser } from '../identity/auth/current-user.decorator.js';
import { InventoryService } from './inventory.service.js';
import {
  InventoryListQueryDto,
  StockAdjustmentDto,
} from './dto/inventory.dto.js';
import { UuidValidationPipe } from '../../common/pipes/uuid-validation.pipe.js';

import type { AuthenticatedUser } from '../identity/auth/supabase-jwt.verifier.js';

class AdjustmentHistoryQueryDto {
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
}

@ApiTags('admin-inventory')
@ApiBearerAuth('supabase-access-token')
@UseGuards(ThrottlerGuard)
@Controller('admin/inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'List inventory with pagination and filters (ADMIN)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'lowStockOnly', required: false, type: Boolean })
  @ApiResponse({ status: 200, description: 'Paginated inventory list' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async listInventory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: InventoryListQueryDto,
  ) {
    return this.inventoryService.listInventory(query, user.id);
  }

  @Get('products')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'List inventory by product with default variant stock (ADMIN)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'lowStockOnly', required: false, type: Boolean })
  @ApiResponse({ status: 200, description: 'Paginated product inventory list' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async listProductInventory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: InventoryListQueryDto,
  ) {
    return this.inventoryService.listProductInventory(query, user.id);
  }

  @Get(':variantId')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get stock details for a variant (ADMIN)' })
  @ApiParam({ name: 'variantId', type: String })
  @ApiResponse({ status: 200, description: 'Stock details' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Inventory not found' })
  async getStockDetails(
    @CurrentUser() user: AuthenticatedUser,
    @Param('variantId', new UuidValidationPipe()) variantId: string,
  ) {
    return this.inventoryService.getStockDetails(variantId, user.id);
  }

  @Post(':variantId/adjustments')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Adjust stock for a variant (ADMIN)' })
  @ApiParam({ name: 'variantId', type: String })
  @ApiBody({ type: StockAdjustmentDto })
  @ApiResponse({ status: 200, description: 'Stock adjusted' })
  @ApiResponse({ status: 400, description: 'Validation error or insufficient stock' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Variant not found' })
  async adjustStock(
    @CurrentUser() user: AuthenticatedUser,
    @Param('variantId', new UuidValidationPipe()) variantId: string,
    @Body() dto: StockAdjustmentDto,
  ) {
    return this.inventoryService.adjustStock(variantId, dto, user.id);
  }

  @Get('low-stock')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'List low-stock variants (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Low-stock variants' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async getLowStock(@CurrentUser() user: AuthenticatedUser) {
    return this.inventoryService.getLowStock(user.id);
  }

  @Get(':variantId/adjustments')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get stock adjustment history for a variant (ADMIN)' })
  @ApiParam({ name: 'variantId', type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Adjustment history' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Variant not found' })
  async getAdjustmentHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('variantId', new UuidValidationPipe()) variantId: string,
    @Query() query: AdjustmentHistoryQueryDto,
  ) {
    return this.inventoryService.getAdjustmentHistory(
      variantId,
      user.id,
      query.page,
      query.limit,
    );
  }
}
