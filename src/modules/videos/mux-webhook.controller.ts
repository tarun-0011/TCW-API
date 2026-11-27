
import {
  Controller,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';

import { WatchVideosService } from '../videos/videos.service.js';

@ApiTags('webhooks')
@Controller('api/v1/webhooks')
export class MuxWebhookController {
  constructor(private readonly videosService: WatchVideosService) {}

  @Post('mux')
  @Throttle({ medium: {} })
  @ApiOperation({ summary: 'Mux webhook endpoint (public, signature verified)' })
  @ApiResponse({ status: 200, description: 'Webhook processed' })
  @ApiResponse({ status: 401, description: 'Invalid signature' })
  async handleMuxWebhook(@Req() req: any) {
    const signature = req.headers['mux-signature'] as string | undefined;

    if (!signature) {
      throw new UnauthorizedException('Mux signature is required');
    }

    const rawBody = req.rawBody;
    if (!rawBody) {
      throw new UnauthorizedException('Missing request body');
    }

    const isValid = await this.videosService.verifyWebhookSignature(
      signature,
      rawBody,
    );

    if (!isValid) {
      throw new UnauthorizedException('Invalid Mux webhook signature');
    }

    const payload = req.body;
    return this.videosService.handleMuxWebhook(payload, null);
  }
}
