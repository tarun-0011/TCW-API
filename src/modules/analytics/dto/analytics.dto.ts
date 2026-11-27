
import {
  IsOptional,
  IsString,
  IsIn,
} from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

export class AnalyticsOverviewResponse {
  @ApiProperty({ description: 'Total products' })
  totalProducts: number;

  @ApiProperty({ description: 'Active products' })
  activeProducts: number;

  @ApiProperty({ description: 'Draft products' })
  draftProducts: number;

  @ApiProperty({ description: 'Archived products' })
  archivedProducts: number;

  @ApiProperty({ description: 'Total stock units across variants' })
  totalStockUnits: number;

  @ApiProperty({ description: 'Low-stock variants count' })
  lowStockVariants: number;

  @ApiProperty({ description: 'Out-of-stock variants count' })
  outOfStockVariants: number;

  @ApiProperty({ description: 'Total videos' })
  totalVideos: number;

  @ApiProperty({ description: 'Published videos' })
  publishedVideos: number;

  @ApiProperty({ description: 'Draft videos' })
  draftVideos: number;

  @ApiProperty({ description: 'Processing videos' })
  processingVideos: number;

  @ApiProperty({ description: 'Failed videos' })
  failedVideos: number;

  @ApiProperty({ description: 'Attention items requiring action' })
  attention: Array<{
    type: string;
    title: string;
    count: number;
    severity: 'low' | 'medium' | 'high';
  }>;
}

export class AnalyticsInventoryResponse {
  @ApiProperty({ description: 'Total stock units' })
  totalStockUnits: number;

  @ApiProperty({ description: 'Low-stock variants' })
  lowStockVariants: number;

  @ApiProperty({ description: 'Out-of-stock variants' })
  outOfStockVariants: number;

  @ApiProperty({ description: 'In-stock variants' })
  inStockVariants: number;

  @ApiProperty({ description: 'Stock distribution by quantity range' })
  stockDistribution: Array<{
    range: string;
    count: number;
    units: number;
  }>;

  @ApiProperty({ description: 'Top low-stock variants' })
  topLowStock: Array<{
    variantId: string;
    productName: string;
    sku: string;
    variantName: string;
    quantity: number;
    threshold: number;
  }>;
}
