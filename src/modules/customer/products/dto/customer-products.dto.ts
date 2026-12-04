
import {
  IsOptional,
  IsString,
  IsIn,
  IsInt,
  Min,
  Max,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ApiPropertyOptional,
} from '@nestjs/swagger';

export const CUSTOMER_PRODUCT_STATUSES = ['ACTIVE'] as const;
export type CustomerProductStatus = (typeof CUSTOMER_PRODUCT_STATUSES)[number];

export const CUSTOMER_PRODUCT_SORT_FIELDS = ['createdAt', 'name', 'sellingPrice'] as const;
export type CustomerProductSortField = (typeof CUSTOMER_PRODUCT_SORT_FIELDS)[number];

export const CUSTOMER_PRODUCT_SORT_ORDERS = ['asc', 'desc'] as const;
export type CustomerProductSortOrder = (typeof CUSTOMER_PRODUCT_SORT_ORDERS)[number];

export class CustomerProductListQueryDto {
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

  @ApiPropertyOptional({ description: 'Filter by category ID', format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Filter by subcategory ID', format: 'uuid' })
  @IsOptional()
  @IsUUID()
  subcategoryId?: string;

  @ApiPropertyOptional({ description: 'Sort field', enum: CUSTOMER_PRODUCT_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsString()
  @IsIn(CUSTOMER_PRODUCT_SORT_FIELDS)
  sort?: CustomerProductSortField;

  @ApiPropertyOptional({ description: 'Sort order', enum: CUSTOMER_PRODUCT_SORT_ORDERS, default: 'desc' })
  @IsOptional()
  @IsString()
  @IsIn(CUSTOMER_PRODUCT_SORT_ORDERS)
  order?: CustomerProductSortOrder;

  @ApiPropertyOptional({ description: 'Filter to in-stock products only', default: false, type: Boolean })
  @IsOptional()
  inStock?: boolean;
}

export interface CustomerProduct {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string | null;
  subcategory: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  sellingPrice: number | null;
  compareAtPrice: number | null;
  attributes: Record<string, unknown>;
  totalStock: number;
  inStock: boolean;
  primaryImageUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerProductDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string | null;
  subcategory: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  sellingPrice: number | null;
  compareAtPrice: number | null;
  attributes: Record<string, unknown>;
  totalStock: number;
  inStock: boolean;
  primaryImage: { id: string; url: string } | null;
  gallery: Array<{ id: string; url: string; displayOrder: number; isPrimary: boolean }>;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerProductListResponse {
  data: CustomerProduct[];
  meta: { page: number; limit: number; total: number };
}
