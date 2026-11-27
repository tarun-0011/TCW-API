
export interface VideoAsset {
  id: string;
  assetId: string;
  playbackId: string | null;
  status: string;
  duration: number | null;
}

export interface UploadResult {
  uploadId: string;
  url: string;
}

export interface VideoProvider {
  createDirectUpload(input: {
    title: string;
    playbackPolicy: 'public' | 'signed';
  }): Promise<UploadResult>;
  getAsset(assetId: string): Promise<VideoAsset>;
  deleteAsset(assetId: string): Promise<void>;
}
