
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { MediaController } from './media.controller.js';
import { TempThumbnailController } from './media.controller.js';
import { MediaService } from './media.service.js';

@Module({
  imports: [DatabaseModule, IdentityModule, AuditModule],
  controllers: [MediaController, TempThumbnailController],
  providers: [MediaService],
  exports: [MediaService],
})
export class MediaModule {}
