
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { AdminController } from './admin.controller.js';
import { AdminBootstrapController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { AuditModule } from '../audit/audit.module.js';

@Module({
  imports: [DatabaseModule, IdentityModule, AuditModule],
  controllers: [AdminController, AdminBootstrapController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
