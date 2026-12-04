
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { DatabaseModule } from './database/database.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { ProductsModule } from './modules/products/products.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { MediaModule } from './modules/media/media.module.js';
import { WatchVideosModule } from './modules/videos/videos.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { SubcategoriesModule } from './modules/subcategories/subcategories.module.js';
import { CustomerModule } from './modules/customer/customer.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ThrottlerModule.forRoot([
      {
        name: 'short',
        ttl: 1000,
        limit: 3,
      },
      {
        name: 'medium',
        ttl: 10000,
        limit: 20,
      },
      {
        name: 'long',
        ttl: 60000,
        limit: 100,
      },
    ]),
    DatabaseModule,
    IdentityModule,
    AuditModule,
    AdminModule,
    ProductsModule,
    InventoryModule,
    MediaModule,
    WatchVideosModule,
    AnalyticsModule,
    CategoriesModule,
    SubcategoriesModule,
    CustomerModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
