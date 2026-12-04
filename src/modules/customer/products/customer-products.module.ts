
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module.js';
import { CustomerProductsController } from './customer-products.controller.js';
import { CustomerProductsService } from './customer-products.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [CustomerProductsController],
  providers: [CustomerProductsService],
})
export class CustomerProductsModule {}
