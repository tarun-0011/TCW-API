
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module.js';
import { CustomerCategoriesController } from './customer-categories.controller.js';
import { CustomerCategoriesService } from './customer-categories.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [CustomerCategoriesController],
  providers: [CustomerCategoriesService],
})
export class CustomerCategoriesModule {}
