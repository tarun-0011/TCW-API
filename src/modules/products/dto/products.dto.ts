import {
  IsOptional,
  IsString,
  IsIn,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsDecimal,
  IsPositive,
  IsArray,
  ValidateNested,
  IsObject,
  IsBoolean,
  IsUUID,
} from 'class-validator';
import { Type, plainToInstance } from 'class-transformer';
import {
  ApiProperty,
  ApiPropertyOptional,
  ApiExtraModels,
  getSchemaPath,
} from '@nestjs/swagger';

export const PRODUCT_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export class ProductListQueryDto {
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

  @ApiPropertyOptional({ description: 'Search by product name or slug', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by product status', enum: PRODUCT_STATUSES })
  @IsOptional()
  @IsString()
  @IsIn(PRODUCT_STATUSES)
  status?: ProductStatus;

  @ApiPropertyOptional({ description: 'Filter by category (free-text legacy field)', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({ description: 'Filter by category ID', format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Filter by subcategory ID', format: 'uuid' })
  @IsOptional()
  @IsUUID()
  subcategoryId?: string;
}

export class CreateProductDto {
  @ApiProperty({ description: 'Product name', example: 'Banarasi Silk Saree' })
  @IsString()
  @Min(1)
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({ description: 'URL slug (auto-generated from name if omitted)', example: 'banarasi-silk-saree' })
  @IsOptional()
  @IsString()
  @Min(1)
  @MaxLength(200)
  slug?: string;

  @ApiPropertyOptional({ description: 'Product description', maxLength: 5000 })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ description: 'Category ID', format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Subcategory ID', format: 'uuid' })
  @IsOptional()
  @IsUUID()
  subcategoryId?: string;

  @ApiProperty({ description: 'Selling price', example: 12999.00 })
  @Type(() => Number)
  @IsDecimal()
  @IsPositive()
  sellingPrice: number;

  @ApiPropertyOptional({ description: 'Compare-at price', example: 15999.00 })
  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  @IsPositive()
  compareAtPrice?: number;

  @ApiPropertyOptional({ description: 'Structured saree attributes (JSON)', example: { fabric: 'Pure Silk', colour: 'Maroon', design: 'Zari Border', occasion: 'Wedding', blousePiece: true, borderType: 'Zari' } })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Initial stock quantity', default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity?: number;

  @ApiPropertyOptional({ description: 'Low-stock threshold', default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;

  @ApiPropertyOptional({ description: 'Product status', enum: PRODUCT_STATUSES, default: 'DRAFT' })
  @IsOptional()
  @IsString()
  @IsIn(PRODUCT_STATUSES)
  status?: ProductStatus;
}

export class UpdateProductDto {
  @ApiPropertyOptional({ description: 'Product name', maxLength: 200 })
  @IsOptional()
  @IsString()
  @Min(1)
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({ description: 'URL slug', maxLength: 200 })
  @IsOptional()
  @IsString()
  @Min(1)
  @MaxLength(200)
  slug?: string;

  @ApiPropertyOptional({ description: 'Product description', maxLength: 5000 })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ description: 'Category ID', format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Subcategory ID', format: 'uuid' })
  @IsOptional()
  @IsUUID()
  subcategoryId?: string;

  @ApiPropertyOptional({ description: 'Selling price' })
  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  @IsPositive()
  sellingPrice?: number;

  @ApiPropertyOptional({ description: 'Compare-at price' })
  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  @IsPositive()
  compareAtPrice?: number;

  @ApiPropertyOptional({ description: 'Structured saree attributes (JSON)' })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Stock quantity', minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity?: number;

  @ApiPropertyOptional({ description: 'Low-stock threshold', minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;

  @ApiPropertyOptional({ description: 'Product status', enum: PRODUCT_STATUSES })
  @IsOptional()
  @IsString()
  @IsIn(PRODUCT_STATUSES)
  status?: ProductStatus;
}

export class ChangeProductStatusDto {
  @ApiProperty({ description: 'New product status', enum: PRODUCT_STATUSES })
  @IsString()
  @IsIn(PRODUCT_STATUSES)
  status: ProductStatus;
}

class VariantInputDto {
  @ApiProperty({ description: 'Variant SKU (must be unique)', example: 'SAREE-MAROON-001' })
  @IsString()
  @Min(1)
  @MaxLength(100)
  sku: string;

  @ApiProperty({ description: 'Variant name', example: 'Maroon Pure Silk' })
  @IsString()
  @Min(1)
  @MaxLength(200)
  name: string;

  @ApiProperty({ description: 'Variant price', example: 12999.00 })
  @Type(() => Number)
  @IsDecimal()
  @IsPositive()
  price: number;

  @ApiPropertyOptional({ description: 'Compare-at price', example: 15999.00 })
  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  @IsPositive()
  compareAtPrice?: number;

  @ApiPropertyOptional({ description: 'Structured variant attributes (JSON)' })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Initial stock quantity', default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity?: number;

  @ApiPropertyOptional({ description: 'Low-stock threshold', default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;
}

export class CreateVariantDto {
  @ApiProperty({ description: 'Variant details' })
  @ValidateNested()
  @Type(() => VariantInputDto)
  variant: VariantInputDto;
}

class UpdateVariantInputDto {
  @ApiPropertyOptional({ description: 'Variant name', maxLength: 200 })
  @IsOptional()
  @IsString()
  @Min(1)
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({ description: 'Variant SKU (must be unique)', maxLength: 100 })
  @IsOptional()
  @IsString()
  @Min(1)
  @MaxLength(100)
  sku?: string;

  @ApiPropertyOptional({ description: 'Variant price' })
  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  @IsPositive()
  price?: number;

  @ApiPropertyOptional({ description: 'Compare-at price' })
  @IsOptional()
  @Type(() => Number)
  @IsDecimal()
  @IsPositive()
  compareAtPrice?: number;

  @ApiPropertyOptional({ description: 'Structured variant attributes (JSON)' })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Whether the variant is active' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Stock quantity', minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity?: number;

  @ApiPropertyOptional({ description: 'Low-stock threshold', minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;
}

export class UpdateVariantDto {
  @ApiProperty({ description: 'Variant update fields' })
  @ValidateNested()
  @Type(() => UpdateVariantInputDto)
  variant: UpdateVariantInputDto;
}
