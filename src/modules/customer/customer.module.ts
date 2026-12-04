
import { Module } from '@nestjs/common';
import { CustomerProductsModule } from './products/customer-products.module.js';
import { CustomerCategoriesModule } from './categories/customer-categories.module.js';

@Module({
  imports: [CustomerProductsModule, CustomerCategoriesModule],
})
export class CustomerModule {}
