import {
  IsOptional,
  IsString,
  IsIn,
  IsInt,
  Min,
  Max,
  MaxLength,
  MinLength,
  IsNumber,
  IsPositive,
  IsArray,
  ValidateNested,
  IsObject,
  IsBoolean,
  IsUUID,
} from 'class-validator';
import { Type, Transform, plainToInstance } from 'class-transformer';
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
  @IsString({ message: 'Saree name must be text' })
  @MinLength(1, { message: 'Saree name is required' })
  @MaxLength(200, { message: 'Saree name must not exceed 200 characters' })
  name: string;

  @ApiPropertyOptional({ description: 'URL slug (auto-generated from name if omitted)', example: 'banarasi-silk-saree' })
  @IsOptional()
  @IsString({ message: 'URL slug must be text' })
  @MinLength(1, { message: 'URL slug is required' })
  @MaxLength(200, { message: 'URL slug must not exceed 200 characters' })
  slug?: string;

  @ApiPropertyOptional({ description: 'Product description', maxLength: 5000 })
  @IsOptional()
  @IsString({ message: 'Description must be text' })
  @MaxLength(5000, { message: 'Description must not exceed 5000 characters' })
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
  @Transform(({ value }) => (value === '' || value === null || value === undefined ? undefined : value))
  @IsNumber()
  @IsPositive({ message: 'Selling price must be greater than 0' })
  sellingPrice: number;

  @ApiPropertyOptional({ description: 'Compare-at price', example: 15999.00 })
  @IsOptional()
  @Type(() => Number)
  @Transform(({ value }) => (value === '' || value === null || value === undefined ? undefined : value))
  @IsNumber()
  @IsPositive({ message: 'Compare-at price must be greater than 0' })
  compareAtPrice?: number;

  @ApiPropertyOptional({ description: 'Structured saree attributes (JSON)', example: { fabric: 'Pure Silk', colour: 'Maroon', design: 'Zari Border', occasion: 'Wedding', blousePiece: true, borderType: 'Zari' } })
  @IsOptional()
  @IsObject({ message: 'Saree attributes must be a valid object' })
  attributes?: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Initial stock quantity', default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @Transform(({ value }) => (value === '' || value === null || value === undefined ? 0 : value))
  @IsInt({ message: 'Quantity must be a whole number' })
  @Min(0, { message: 'Quantity cannot be negative' })
  quantity?: number;

  @ApiPropertyOptional({ description: 'Low-stock threshold', default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @Transform(({ value }) => (value === '' || value === null || value === undefined ? 0 : value))
  @IsInt({ message: 'Low-stock threshold must be a whole number' })
  @Min(0, { message: 'Low-stock threshold cannot be negative' })
  lowStockThreshold?: number;

  @ApiPropertyOptional({ description: 'Product status', enum: PRODUCT_STATUSES, default: 'DRAFT' })
  @IsOptional()
  @IsString({ message: 'Status must be valid' })
  @IsIn(PRODUCT_STATUSES, { message: 'Status must be one of: DRAFT, ACTIVE, ARCHIVED' })
  status?: ProductStatus;
}

export class UpdateProductDto {
  @ApiPropertyOptional({ description: 'Product name', maxLength: 200 })
  @IsOptional()
  @IsString({ message: 'Saree name must be text' })
  @MinLength(1, { message: 'Saree name is required' })
  @MaxLength(200, { message: 'Saree name must not exceed 200 characters' })
  name?: string;

  @ApiPropertyOptional({ description: 'URL slug', maxLength: 200 })
  @IsOptional()
  @IsString({ message: 'URL slug must be text' })
  @MinLength(1, { message: 'URL slug is required' })
  @MaxLength(200, { message: 'URL slug must not exceed 200 characters' })
  slug?: string;

  @ApiPropertyOptional({ description: 'Product description', maxLength: 5000 })
  @IsOptional()
  @IsString({ message: 'Description must be text' })
  @MaxLength(5000, { message: 'Description must not exceed 5000 characters' })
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
  @Transform(({ value }) => (value === '' || value === null || value === undefined ? undefined : value))
  @IsNumber()
  @IsPositive({ message: 'Selling price must be greater than 0' })
  sellingPrice?: number;

  @ApiPropertyOptional({ description: 'Compare-at price' })
  @IsOptional()
  @Type(() => Number)
  @Transform(({ value }) => (value === '' || value === null || value === undefined ? undefined : value))
  @IsNumber()
  @IsPositive({ message: 'Compare-at price must be greater than 0' })
  compareAtPrice?: number;

  @ApiPropertyOptional({ description: 'Structured saree attributes (JSON)' })
  @IsOptional()
  @IsObject({ message: 'Saree attributes must be a valid object' })
  attributes?: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Stock quantity', minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @Transform(({ value }) => (value === '' || value === null || value === undefined ? 0 : value))
  @IsInt({ message: 'Quantity must be a whole number' })
  @Min(0, { message: 'Quantity cannot be negative' })
  quantity?: number;

  @ApiPropertyOptional({ description: 'Low-stock threshold', minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @Transform(({ value }) => (value === '' || value === null || value === undefined ? 0 : value))
  @IsInt({ message: 'Low-stock threshold must be a whole number' })
  @Min(0, { message: 'Low-stock threshold cannot be negative' })
  lowStockThreshold?: number;

  @ApiPropertyOptional({ description: 'Product status', enum: PRODUCT_STATUSES })
  @IsOptional()
  @IsString({ message: 'Status must be valid' })
  @IsIn(PRODUCT_STATUSES, { message: 'Status must be one of: DRAFT, ACTIVE, ARCHIVED' })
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
  @MinLength(1)
  @MaxLength(100)
  sku: string;

  @ApiProperty({ description: 'Variant name', example: 'Maroon Pure Silk' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @ApiProperty({ description: 'Variant price', example: 12999.00 })
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  price: number;

  @ApiPropertyOptional({ description: 'Compare-at price', example: 15999.00 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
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
  @IsString({ message: 'Variant name must be text' })
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({ description: 'Variant SKU (must be unique)', maxLength: 100 })
  @IsOptional()
  @IsString({ message: 'Variant SKU must be text' })
  @MinLength(1)
  @MaxLength(100)
  sku?: string;

  @ApiPropertyOptional({ description: 'Variant price' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  price?: number;

  @ApiPropertyOptional({ description: 'Compare-at price' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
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
