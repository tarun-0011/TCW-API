
import {
  Controller,
  Get,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';

import { CustomerCategoriesService } from './customer-categories.service.js';
import type { CustomerCategoryListResponse } from './dto/customer-categories.dto.js';

@ApiTags('customer-categories')
@UseGuards(ThrottlerGuard)
@Controller('categories')
export class CustomerCategoriesController {
  constructor(private readonly categoriesService: CustomerCategoriesService) {}

  @Get()
  @Throttle({ medium: {} })
  @ApiOperation({ summary: 'List customer-visible categories with subcategories' })
  @ApiResponse({ status: 200, description: 'Customer category list' })
  async listCategories(): Promise<CustomerCategoryListResponse> {
    return this.categoriesService.listCategories();
  }
}
