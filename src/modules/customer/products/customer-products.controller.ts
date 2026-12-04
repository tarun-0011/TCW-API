
import {
  Controller,
  Get,
  Query,
  Param,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiParam,
} from '@nestjs/swagger';

import { CustomerProductsService } from './customer-products.service.js';
import { CustomerProductListQueryDto } from './dto/customer-products.dto.js';
import type { CustomerProductListResponse, CustomerProductDetail } from './dto/customer-products.dto.js';

@ApiTags('customer-products')
@UseGuards(ThrottlerGuard)
@Controller('products')
export class CustomerProductsController {
  constructor(private readonly productsService: CustomerProductsService) {}

  @Get()
  @Throttle({ medium: {} })
  @ApiOperation({ summary: 'List customer-visible products' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'categoryId', required: false, type: String })
  @ApiQuery({ name: 'subcategoryId', required: false, type: String })
  @ApiQuery({ name: 'sort', required: false, enum: ['createdAt', 'name', 'sellingPrice'] })
  @ApiQuery({ name: 'order', required: false, enum: ['asc', 'desc'] })
  @ApiQuery({ name: 'inStock', required: false, type: Boolean })
  @ApiResponse({ status: 200, description: 'Paginated customer product list' })
  async listProducts(
    @Query() query: CustomerProductListQueryDto,
  ): Promise<CustomerProductListResponse> {
    return this.productsService.listProducts(query);
  }

  @Get(':slug')
  @Throttle({ medium: {} })
  @ApiOperation({ summary: 'Get a customer-visible product by slug' })
  @ApiParam({ name: 'slug', type: String })
  @ApiResponse({ status: 200, description: 'Product detail' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async getProductDetail(
    @Param('slug') slug: string,
  ): Promise<CustomerProductDetail> {
    return this.productsService.getProductDetail(slug);
  }
}
