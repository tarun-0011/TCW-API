
import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VideoProvider, VideoAsset, UploadResult } from './mux.provider.interface.js';

const MUX_API_BASE = 'https://api.mux.com/video/v1';

@Injectable()
export class MuxVideoProvider implements VideoProvider {
  private readonly logger = new Logger(MuxVideoProvider.name);

  constructor(private readonly configService: ConfigService) {}

  private get authHeaders(): Record<string, string> {
    const tokenId = this.configService.getOrThrow<string>('MUX_TOKEN_ID');
    const tokenSecret = this.configService.getOrThrow<string>('MUX_TOKEN_SECRET');
    const credentials = Buffer.from(`${tokenId}:${tokenSecret}`).toString('base64');
    return {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/json',
    };
  }

  async createDirectUpload(input: {
    title: string;
    playbackPolicy: 'public' | 'signed';
  }): Promise<UploadResult> {
    const res = await fetch(`${MUX_API_BASE}/upload-requests`, {
      method: 'POST',
      headers: this.authHeaders,
      body: JSON.stringify({
        new_asset_settings: {
          playback_policy: [input.playbackPolicy],
          passthrough: input.title,
        },
        cors_origin: '*',
      }),
    });

    if (!res.ok) {
      const errorBody = await res.text().catch(() => '');
      this.logger.error(`Mux direct upload failed: ${res.status} ${errorBody}`);
      throw new BadRequestException('Failed to create Mux direct upload');
    }

    const data = await res.json();
    return {
      uploadId: data.data.id,
      url: data.data.url,
    };
  }

  async getAsset(assetId: string): Promise<VideoAsset> {
    const res = await fetch(`${MUX_API_BASE}/assets/${assetId}`, {
      method: 'GET',
      headers: this.authHeaders,
    });

    if (!res.ok) {
      const errorBody = await res.text().catch(() => '');
      this.logger.error(`Mux get asset failed: ${res.status} ${errorBody}`);
      throw new BadRequestException('Failed to fetch Mux asset');
    }

    const data = await res.json();
    const asset = data.data;

    return {
      id: asset.id,
      assetId: asset.id,
      playbackId: asset.playback_ids?.[0]?.id ?? null,
      status: asset.status,
      duration: asset.duration ?? null,
    };
  }

  async deleteAsset(assetId: string): Promise<void> {
    const res = await fetch(`${MUX_API_BASE}/assets/${assetId}`, {
      method: 'DELETE',
      headers: this.authHeaders,
    });

    if (!res.ok) {
      const errorBody = await res.text().catch(() => '');
      this.logger.error(`Mux delete asset failed: ${res.status} ${errorBody}`);
      throw new BadRequestException('Failed to delete Mux asset');
    }
  }
}
