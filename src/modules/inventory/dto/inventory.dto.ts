
import {
  IsOptional,
  IsString,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsIn,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

export const ADJUSTMENT_REASONS = [
  'RECEIVED',
  'SOLD',
  'DAMAGED',
  'EXPIRED',
  'CORRECTION',
  'RETURNED',
] as const;
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];

export class InventoryListQueryDto {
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

  @ApiPropertyOptional({ description: 'Filter by product name or variant SKU', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by low-stock only' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  lowStockOnly?: boolean;
}

export class StockAdjustmentDto {
  @ApiProperty({ description: 'Quantity change (positive for restock, negative for deduction)', example: 10 })
  @Type(() => Number)
  @IsInt()
  quantityChange: number;

  @ApiProperty({ description: 'Reason for adjustment', enum: ADJUSTMENT_REASONS, example: 'RECEIVED' })
  @IsString()
  @IsIn(ADJUSTMENT_REASONS)
  reason: AdjustmentReason;
}

export class StockDetailResponse {
  @ApiProperty({ description: 'Variant ID' })
  variantId: string;

  @ApiProperty({ description: 'Product ID' })
  productId: string;

  @ApiProperty({ description: 'Product name' })
  productName: string;

  @ApiProperty({ description: 'Variant SKU' })
  sku: string;

  @ApiProperty({ description: 'Variant name' })
  variantName: string;

  @ApiProperty({ description: 'Available quantity' })
  quantity: number;

  @ApiProperty({ description: 'Low-stock threshold' })
  lowStockThreshold: number;

  @ApiProperty({ description: 'Is low stock' })
  isLowStock: boolean;

  @ApiProperty({ description: 'Is out of stock' })
  isOutOfStock: boolean;
}

export class LowStockItem {
  @ApiProperty({ description: 'Variant ID' })
  variantId: string;

  @ApiProperty({ description: 'Product ID' })
  productId: string;

  @ApiProperty({ description: 'Product name' })
  productName: string;

  @ApiProperty({ description: 'Variant SKU' })
  sku: string;

  @ApiProperty({ description: 'Variant name' })
  variantName: string;

  @ApiProperty({ description: 'Available quantity' })
  quantity: number;

  @ApiProperty({ description: 'Low-stock threshold' })
  lowStockThreshold: number;

  @ApiProperty({ description: 'Days of stock remaining (estimate)' })
  daysOfStock: number | null;
}

export class InventoryAdjustmentEntry {
  @ApiProperty({ description: 'Adjustment ID' })
  id: string;

  @ApiProperty({ description: 'Quantity change' })
  quantityChange: number;

  @ApiProperty({ description: 'Reason' })
  reason: string;

  @ApiProperty({ description: 'Changed by (user ID)' })
  changedBy: string | null;

  @ApiProperty({ description: 'Created at' })
  createdAt: Date;
}
