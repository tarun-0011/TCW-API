
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { WatchVideosController } from './videos.controller.js';
import { MuxWebhookController } from './mux-webhook.controller.js';
import { WatchVideosService } from './videos.service.js';
import { MuxVideoProvider } from './mux.provider.js';

@Module({
  imports: [DatabaseModule, IdentityModule, AuditModule],
  controllers: [WatchVideosController, MuxWebhookController],
  providers: [WatchVideosService, MuxVideoProvider],
  exports: [WatchVideosService, MuxVideoProvider],
})
export class WatchVideosModule {}
