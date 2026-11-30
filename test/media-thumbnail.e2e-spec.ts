import { Test, type TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import request from 'supertest';
import { vi } from 'vitest';
import { ThrottlerGuard } from '@nestjs/throttler';

import { AppModule } from '../src/app.module.js';
import { ApiExceptionFilter } from '../src/common/filters/api-exception.filter.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { SupabaseJwtVerifier } from '../src/modules/identity/auth/supabase-jwt.verifier.js';
import { AuditService } from '../src/modules/audit/audit.service.js';
import {
  __mockSignedUploadUrl,
  __mockList,
} from '@supabase/supabase-js';

const adminUserId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';
const customerUserId = 'a1b2c3d4-5567-4311-9372-fda14f10ba0f';

// Mock Supabase storage client using inline factory (vi.mock is hoisted)
vi.mock('@supabase/supabase-js', () => {
  const mockSignedUploadUrl = vi.fn();
  const mockList = vi.fn();
  const mockStorageFrom = vi.fn(() => ({
    createSignedUploadUrl: mockSignedUploadUrl,
    list: mockList,
  }));
  // storage is a property object (not a method), matching the real Supabase client
  const mockStorage = { from: mockStorageFrom };
  const mockCreateClient = vi.fn(() => ({
    storage: mockStorage,
  }));
  return {
    createClient: mockCreateClient,
    __mockSignedUploadUrl: mockSignedUploadUrl,
    __mockList: mockList,
  };
});

describe('Media thumbnail endpoints (e2e)', () => {
  let app: INestApplication;

  const verify = vi.fn();

  const prisma = {
    product: {
      findUnique: vi.fn(),
    },
    productVariant: {
      findUnique: vi.fn(),
    },
    productMedia: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    inventory: {
      findUnique: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      aggregate: vi.fn(),
    },
    inventoryAdjustment: {
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    watchVideo: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      create: vi.fn(),
    },
    watchVideoProduct: {
      findMany: vi.fn(),
      aggregate: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    userProfile: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
    },
    userRole: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    role: {
      findUnique: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    videoWebhookEvent: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn(),
    $queryRawUnsafe: vi.fn(),
  };

  const audit = {
    log: vi.fn(),
  };

  const adminProfile = {
    id: adminUserId,
    displayName: 'Admin User',
    avatarUrl: null,
    status: 'ACTIVE',
    createdAt: new Date('2026-11-11T10:00:00.000Z'),
    roles: [{ role: { name: 'ADMIN' } }],
    updatedAt: new Date('2026-11-11T10:00:00.000Z'),
  };

  const customerProfile = {
    id: customerUserId,
    displayName: 'Customer User',
    avatarUrl: null,
    status: 'ACTIVE',
    createdAt: new Date('2026-11-11T10:00:00.000Z'),
    roles: [{ role: { name: 'CUSTOMER' } }],
    updatedAt: new Date('2026-11-11T10:00:00.000Z'),
  };

  beforeAll(async () => {
    process.env.ADMIN_BOOTSTRAP_TOKEN = 'test-bootstrap-token';
    process.env.BOOTSTRAP_TARGET_USER_ID = customerUserId;
    process.env.SUPABASE_URL = 'https://test.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
    process.env.SUPABASE_STORAGE_BUCKET = 'product-media';

    verify.mockImplementation(async (token: string) => {
      if (token !== 'valid-admin-token' && token !== 'valid-customer-token') {
        throw new UnauthorizedException('Invalid or expired access token');
      }
      if (token === 'valid-admin-token') {
        return {
          id: adminUserId,
          email: 'admin@example.com',
          phone: undefined,
          supabaseRole: 'authenticated',
        };
      }
      return {
        id: customerUserId,
        email: 'customer@example.com',
        phone: undefined,
        supabaseRole: 'authenticated',
      };
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SupabaseJwtVerifier)
      .useValue({ verify })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AuditService)
      .useValue(audit)
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
  });

  beforeEach(() => {
    // Set up default Supabase mock implementations
    __mockSignedUploadUrl.mockResolvedValue({
      data: { signedUrl: 'https://test.supabase.co/storage/v1/upload/signed-url' },
      error: null,
    });
    __mockList.mockResolvedValue({
      data: [{ name: 'thumb.jpg', size: 1234, updatedAt: new Date().toISOString() }],
      error: null,
    });

    prisma.userProfile.findUnique.mockResolvedValue(adminProfile);
    prisma.userRole.findMany.mockResolvedValue([
      { role: { name: 'ADMIN' } },
    ]);
    audit.log.mockResolvedValue(undefined);
    prisma.$transaction.mockImplementation(
      async (callback: any) => callback(prisma),
    );
    prisma.$queryRawUnsafe.mockResolvedValue([]);
  });

  const setAdminAuth = () => ({
    Authorization: 'Bearer valid-admin-token',
  });

  const setCustomerAuth = () => ({
    Authorization: 'Bearer valid-customer-token',
  });

  describe('POST /api/v1/admin/products/temp/thumbnail/upload-url', () => {
    it('should reject requests without an access token', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/products/temp/thumbnail/upload-url')
        .send({ mediaType: 'image', fileName: 'thumb.jpg' })
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
      });
    });

    it('should reject a customer without the ADMIN role', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.findMany.mockResolvedValue([
        { role: { name: 'CUSTOMER' } },
      ]);

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/products/temp/thumbnail/upload-url')
        .set(setCustomerAuth())
        .send({ mediaType: 'image', fileName: 'thumb.jpg' })
        .expect(403);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 403,
      });
    });

    it('should reject a path traversal file name', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/products/temp/thumbnail/upload-url')
        .set(setAdminAuth())
        .send({ mediaType: 'image', fileName: '../../../etc/passwd' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 400,
      });
    });

    it('should reject a missing fileName', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/products/temp/thumbnail/upload-url')
        .set(setAdminAuth())
        .send({ mediaType: 'image' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 400,
      });
    });

    it('should generate a signed upload URL for a valid thumbnail request', async () => {
      __mockSignedUploadUrl.mockResolvedValue({
        data: { signedUrl: 'https://test.supabase.co/storage/v1/upload/signed-url' },
        error: null,
      });

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/products/temp/thumbnail/upload-url')
        .set(setAdminAuth())
        .send({ mediaType: 'image', fileName: 'thumbnail-1234567890.jpg' })
        .expect(200);

      expect(response.body.uploadUrl).toBe(
        'https://test.supabase.co/storage/v1/upload/signed-url',
      );
      expect(response.body.storagePath).toMatch(/^temp\/thumbnails\/[^/]+\/thumbnail-1234567890\.jpg$/);
      expect(response.body.expiresAt).toBeDefined();
      expect(__mockSignedUploadUrl).toHaveBeenCalled();
      expect(audit.log).toHaveBeenCalledWith({
        actorUserId: adminUserId,
        action: 'admin.generate_thumbnail_upload_url',
        entityType: 'temp_thumbnails',
        metadata: {
          storagePath: response.body.storagePath,
          mediaType: 'image',
          fileName: 'thumbnail-1234567890.jpg',
        },
      });
    });
  });

  describe('POST /api/v1/admin/products/temp/thumbnail', () => {
    it('should reject requests without an access token', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/products/temp/thumbnail')
        .send({ storagePath: 'temp/thumbnails/abc/thumb.jpg', mediaType: 'image' })
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
      });
    });

    it('should reject a customer without the ADMIN role', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.findMany.mockResolvedValue([
        { role: { name: 'CUSTOMER' } },
      ]);

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/products/temp/thumbnail')
        .set(setCustomerAuth())
        .send({ storagePath: 'temp/thumbnails/abc/thumb.jpg', mediaType: 'image' })
        .expect(403);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 403,
      });
    });

    it('should reject a path traversal storage path', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/products/temp/thumbnail')
        .set(setAdminAuth())
        .send({ storagePath: '../../../etc/passwd', mediaType: 'image' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 400,
      });
    });

    it('should reject when the uploaded file is not found in storage', async () => {
      __mockList.mockResolvedValue({ data: [], error: null });

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/products/temp/thumbnail')
        .set(setAdminAuth())
        .send({ storagePath: 'temp/thumbnails/abc/thumb.jpg', mediaType: 'image' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 400,
      });
    });

    it('should register a thumbnail when the file exists in storage', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/products/temp/thumbnail')
        .set(setAdminAuth())
        .send({ storagePath: 'temp/thumbnails/abc/thumb.jpg', mediaType: 'image' })
        .expect(201);

      expect(response.body.storagePath).toBe('temp/thumbnails/abc/thumb.jpg');
      expect(response.body.mediaType).toBe('image');
      expect(response.body.url).toContain('temp/thumbnails/abc/thumb.jpg');
      expect(audit.log).toHaveBeenCalledWith({
        actorUserId: adminUserId,
        action: 'admin.register_thumbnail',
        entityType: 'temp_thumbnails',
        metadata: {
          storagePath: 'temp/thumbnails/abc/thumb.jpg',
          mediaType: 'image',
          url: expect.any(String),
        },
      });
    });
  });

  describe('PATCH /api/v1/admin/watch-videos/:id — thumbnail persistence', () => {
    const videoId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';

    const existingVideo = {
      id: videoId,
      title: 'Test Video',
      description: 'A test video',
      thumbnailPath: null,
      provider: 'mux',
      providerUploadId: null,
      providerAssetId: null,
      playbackId: null,
      processingStatus: 'READY',
      publicationStatus: 'DRAFT',
      durationSeconds: null,
      publishedAt: null,
      createdBy: adminUserId,
      createdAt: new Date('2026-11-11T10:00:00.000Z'),
      updatedAt: new Date('2026-11-11T10:00:00.000Z'),
    };

    beforeEach(() => {
      prisma.userProfile.findUnique.mockResolvedValue(adminProfile);
      prisma.userRole.findMany.mockResolvedValue([
        { role: { name: 'ADMIN' } },
      ]);
      audit.log.mockResolvedValue(undefined);
      prisma.$transaction.mockImplementation(
        async (callback: any) => callback(prisma),
      );
      prisma.$queryRawUnsafe.mockResolvedValue([]);
    });

    it('should reject requests without an access token', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/watch-videos/${videoId}`)
        .send({ thumbnailPath: 'temp/thumbnails/abc/thumb.jpg' })
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
      });
    });

    it('should reject a customer without the ADMIN role', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.findMany.mockResolvedValue([
        { role: { name: 'CUSTOMER' } },
      ]);

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/watch-videos/${videoId}`)
        .set(setCustomerAuth())
        .send({ thumbnailPath: 'temp/thumbnails/abc/thumb.jpg' })
        .expect(403);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 403,
      });
    });

    it('should reject an invalid thumbnail path', async () => {
      prisma.watchVideo.findUnique.mockResolvedValue(existingVideo);

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/watch-videos/${videoId}`)
        .set(setAdminAuth())
        .send({ thumbnailPath: '../../../etc/passwd' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 400,
      });
    });

    it('should reject a non-temp-thumbnails path', async () => {
      prisma.watchVideo.findUnique.mockResolvedValue(existingVideo);

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/watch-videos/${videoId}`)
        .set(setAdminAuth())
        .send({ thumbnailPath: 'products/abc/thumb.jpg' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 400,
      });
    });

    it('should update video thumbnail_path with a valid temp/thumbnails path', async () => {
      const updatedVideo = { ...existingVideo, thumbnailPath: 'temp/thumbnails/abc/thumb.jpg' };
      prisma.watchVideo.findUnique.mockResolvedValue(existingVideo);
      prisma.watchVideo.update.mockResolvedValue(updatedVideo);

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/watch-videos/${videoId}`)
        .set(setAdminAuth())
        .send({ thumbnailPath: 'temp/thumbnails/abc/thumb.jpg' })
        .expect(200);

      expect(response.body.thumbnailPath).toBe('temp/thumbnails/abc/thumb.jpg');
      expect(prisma.watchVideo.update).toHaveBeenCalledWith({
        where: { id: videoId },
        data: expect.objectContaining({
          thumbnailPath: 'temp/thumbnails/abc/thumb.jpg',
        }),
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorUserId: adminUserId,
        targetUserId: videoId,
        action: 'admin.update_watch_video',
        entityType: 'watch_videos',
        entityId: videoId,
        metadata: {
          title: undefined,
          description: undefined,
          thumbnailPath: 'temp/thumbnails/abc/thumb.jpg',
        },
      });
    });

    it('should update only thumbnail_path without changing other fields', async () => {
      const updatedVideo = { ...existingVideo, thumbnailPath: 'temp/thumbnails/def/thumb.jpg' };
      prisma.watchVideo.findUnique.mockResolvedValue(existingVideo);
      prisma.watchVideo.update.mockResolvedValue(updatedVideo);

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/watch-videos/${videoId}`)
        .set(setAdminAuth())
        .send({ thumbnailPath: 'temp/thumbnails/def/thumb.jpg' })
        .expect(200);

      expect(response.body.thumbnailPath).toBe('temp/thumbnails/def/thumb.jpg');
      expect(prisma.watchVideo.update).toHaveBeenCalledWith({
        where: { id: videoId },
        data: expect.objectContaining({
          thumbnailPath: 'temp/thumbnails/def/thumb.jpg',
          title: existingVideo.title,
          description: existingVideo.description,
        }),
      });
    });

    it('should reject updating a video that does not exist', async () => {
      prisma.watchVideo.findUnique.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/watch-videos/${videoId}`)
        .set(setAdminAuth())
        .send({ thumbnailPath: 'temp/thumbnails/abc/thumb.jpg' })
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 404,
      });
    });

    it('should not affect other videos when updating one video thumbnail', async () => {
      const otherVideoId = 'a1b2c3d4-5567-4311-9372-fda14f10ba99';
      prisma.watchVideo.findUnique.mockResolvedValue(existingVideo);
      prisma.watchVideo.update.mockResolvedValue({
        ...existingVideo,
        thumbnailPath: 'temp/thumbnails/abc/thumb.jpg',
      });

      await request(app.getHttpServer())
        .patch(`/api/v1/admin/watch-videos/${videoId}`)
        .set(setAdminAuth())
        .send({ thumbnailPath: 'temp/thumbnails/abc/thumb.jpg' })
        .expect(200);

      const updateCall = prisma.watchVideo.update.mock.calls[0];
      expect(updateCall[0].where.id).toBe(videoId);
      expect(updateCall[0].where.id).not.toBe(otherVideoId);
    });
  });
});
