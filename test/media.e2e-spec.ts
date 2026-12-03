import { Test, type TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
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
  __mockRemove,
} from '@supabase/supabase-js';

const adminUserId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';
const customerUserId = 'a1b2c3d4-5567-4311-9372-fda14f10ba0f';
const productId = 'dfe55553-2595-4973-a735-0414c08fed08';
const otherProductId = 'dfe55553-2595-4973-a735-0414c08fed09';
const mediaId = 'e42b7af6-5567-4311-9372-fda14f10ba01';

vi.mock('@supabase/supabase-js', () => {
  const mockSignedUploadUrl = vi.fn();
  const mockList = vi.fn();
  const mockRemove = vi.fn();
  const mockStorageFrom = vi.fn(() => ({
    createSignedUploadUrl: mockSignedUploadUrl,
    list: mockList,
    remove: mockRemove,
  }));
  const mockStorage = { from: mockStorageFrom };
  const mockCreateClient = vi.fn(() => ({
    storage: mockStorage,
  }));
  return {
    createClient: mockCreateClient,
    __mockSignedUploadUrl: mockSignedUploadUrl,
    __mockList: mockList,
    __mockRemove: mockRemove,
  };
});

describe('Product media endpoints (e2e)', () => {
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
    userProfile: {
      findUnique: vi.fn(),
    },
    userRole: {
      findMany: vi.fn(),
    },
    role: {
      findUnique: vi.fn(),
    },
    auditLog: {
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

  const existingProduct = { id: productId, name: 'Saree', slug: 'saree' };

  const existingPrimaryMedia = {
    id: mediaId,
    productId,
    storagePath: `products/${productId}/products/first.jpg`,
    mediaType: 'image',
    displayOrder: 0,
    isPrimary: true,
    createdAt: new Date(),
  };

  const existingSecondaryMedia = {
    id: 'e42b7af6-5567-4311-9372-fda14f10ba02',
    productId,
    storagePath: `products/${productId}/products/second.jpg`,
    mediaType: 'image',
    displayOrder: 1,
    isPrimary: false,
    createdAt: new Date(),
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
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  beforeEach(() => {
    vi.clearAllMocks();

    __mockSignedUploadUrl.mockResolvedValue({
      data: { signedUrl: 'https://test.supabase.co/storage/v1/upload/signed-url' },
      error: null,
    });
    __mockList.mockResolvedValue({
      data: [
        {
          name: 'file.jpg',
          size: 100,
          updatedAt: new Date().toISOString(),
          metadata: { mimetype: 'image/jpeg', size: 100 },
        },
      ],
      error: null,
    });
    __mockRemove.mockResolvedValue({ data: [], error: null });

    prisma.userProfile.findUnique.mockResolvedValue(adminProfile);
    prisma.userRole.findMany.mockResolvedValue([{ role: { name: 'ADMIN' } }]);
    prisma.role.findUnique.mockResolvedValue({ id: 'admin-role-id', name: 'ADMIN' });
    audit.log.mockResolvedValue(undefined);
    prisma.$transaction.mockImplementation(async (callback: any) => callback(prisma));
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    prisma.product.findUnique.mockResolvedValue(existingProduct);
  });

  const setAdminAuth = () => ({ Authorization: 'Bearer valid-admin-token' });
  const setCustomerAuth = () => ({ Authorization: 'Bearer valid-customer-token' });

  describe('POST /api/v1/admin/products/:productId/media/upload-url', () => {
    it('should reject requests without an access token', async () => {
      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media/upload-url`)
        .send({ mediaType: 'image', fileName: 'file.jpg' })
        .expect(401);

      expect(response.body).toMatchObject({ success: false, statusCode: 401 });
    });

    it('should reject a customer without the ADMIN role', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.findMany.mockResolvedValue([{ role: { name: 'CUSTOMER' } }]);

      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media/upload-url`)
        .set(setCustomerAuth())
        .send({ mediaType: 'image', fileName: 'file.jpg' })
        .expect(403);

      expect(response.body).toMatchObject({ success: false, statusCode: 403 });
    });

    it('should reject a missing product', async () => {
      prisma.product.findUnique.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media/upload-url`)
        .set(setAdminAuth())
        .send({ mediaType: 'image', fileName: 'file.jpg' })
        .expect(404);

      expect(response.body).toMatchObject({ success: false, statusCode: 404 });
    });

    it('should reject an invalid media type', async () => {
      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media/upload-url`)
        .set(setAdminAuth())
        .send({ mediaType: 'video', fileName: 'file.mp4' })
        .expect(400);

      expect(response.body).toMatchObject({ success: false, statusCode: 400 });
    });

    it('should reject a declared unsupported MIME type', async () => {
      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media/upload-url`)
        .set(setAdminAuth())
        .send({ mediaType: 'image', fileName: 'file.bmp', mimeType: 'image/bmp' })
        .expect(400);

      expect(response.body).toMatchObject({ success: false, statusCode: 400 });
    });

    it('should reject an oversized declared file size', async () => {
      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media/upload-url`)
        .set(setAdminAuth())
        .send({ mediaType: 'image', fileName: 'file.jpg', fileSize: 9999999999 })
        .expect(400);

      expect(response.body).toMatchObject({ success: false, statusCode: 400 });
    });

    it('should generate a signed upload URL for a valid request', async () => {
      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media/upload-url`)
        .set(setAdminAuth())
        .send({ mediaType: 'image', fileName: 'file.jpg', mimeType: 'image/jpeg', fileSize: 1024 })
        .expect(201);

      expect(response.body.uploadUrl).toBe('https://test.supabase.co/storage/v1/upload/signed-url');
      expect(response.body.storagePath).toContain(productId);
      expect(response.body.expiresAt).toBeDefined();
      expect(__mockSignedUploadUrl).toHaveBeenCalled();
    });

    it('should return a 400 when Supabase fails to generate the upload URL', async () => {
      __mockSignedUploadUrl.mockResolvedValue({
        data: null,
        error: { message: 'Bucket not found' },
      });

      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media/upload-url`)
        .set(setAdminAuth())
        .send({ mediaType: 'image', fileName: 'file.jpg' })
        .expect(400);

      expect(response.body.message).toContain('Failed to generate upload URL');
    });
  });

  describe('POST /api/v1/admin/products/:productId/media (register)', () => {
    const storagePath = `products/${productId}/products/file.jpg`;

    it('should reject requests without an access token', async () => {
      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media`)
        .send({ storagePath, mediaType: 'image' })
        .expect(401);

      expect(response.body).toMatchObject({ success: false, statusCode: 401 });
    });

    it('should reject a customer without the ADMIN role', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.findMany.mockResolvedValue([{ role: { name: 'CUSTOMER' } }]);

      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media`)
        .set(setCustomerAuth())
        .send({ storagePath, mediaType: 'image' })
        .expect(403);

      expect(response.body).toMatchObject({ success: false, statusCode: 403 });
    });

    it('should reject a missing product', async () => {
      prisma.product.findUnique.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media`)
        .set(setAdminAuth())
        .send({ storagePath, mediaType: 'image' })
        .expect(404);

      expect(response.body).toMatchObject({ success: false, statusCode: 404 });
    });

    it('should reject an unsupported actual MIME type and clean up the orphaned file', async () => {
      __mockList.mockResolvedValue({
        data: [{ name: 'file.jpg', size: 100, metadata: { mimetype: 'image/bmp', size: 100 } }],
        error: null,
      });

      prisma.productMedia.create.mockResolvedValue({
        id: 'e42b7af6-5567-4311-9372-fda14f10ba03',
        productId,
        storagePath,
        mediaType: 'image',
        displayOrder: 0,
        isPrimary: false,
      });

      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media`)
        .set(setAdminAuth())
        .send({ storagePath, mediaType: 'image' })
        .expect(400);

      expect(response.body).toMatchObject({ success: false, statusCode: 400 });
      expect(__mockRemove).toHaveBeenCalledWith([storagePath]);
      expect(prisma.productMedia.create).not.toHaveBeenCalled();
    });

    it('should reject an oversized actual file and clean up the orphaned file', async () => {
      __mockList.mockResolvedValue({
        data: [{ name: 'file.jpg', size: 9999999999, metadata: { mimetype: 'image/jpeg', size: 9999999999 } }],
        error: null,
      });

      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media`)
        .set(setAdminAuth())
        .send({ storagePath, mediaType: 'image' })
        .expect(400);

      expect(response.body).toMatchObject({ success: false, statusCode: 400 });
      expect(__mockRemove).toHaveBeenCalledWith([storagePath]);
    });

    it('should register media when the actual object metadata is valid', async () => {
      const created = { id: 'e42b7af6-5567-4311-9372-fda14f10ba03', productId, storagePath, mediaType: 'image', displayOrder: 0, isPrimary: false, createdAt: new Date() };
      prisma.productMedia.create.mockResolvedValue(created);

      const response = await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media`)
        .set(setAdminAuth())
        .send({ storagePath, mediaType: 'image' })
        .expect(201);

      expect(response.body.id).toBe('e42b7af6-5567-4311-9372-fda14f10ba03');
      expect(response.body.storagePath).toBe(storagePath);
      expect(prisma.productMedia.create).toHaveBeenCalled();
    });

    it('should mark media as primary and unset other primaries when isPrimary is true', async () => {
      prisma.productMedia.create.mockResolvedValue({ ...existingPrimaryMedia, isPrimary: true });

      await request(app.getHttpServer())
        .post(`/api/v1/admin/products/${productId}/media`)
        .set(setAdminAuth())
        .send({ storagePath, mediaType: 'image', isPrimary: true })
        .expect(201);

      expect(prisma.productMedia.updateMany).toHaveBeenCalledWith({
        where: { productId, isPrimary: true },
        data: { isPrimary: false },
      });
    });
  });

  describe('PATCH /api/v1/admin/products/:productId/media/:mediaId/primary', () => {
    it('should reject a customer without the ADMIN role', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.findMany.mockResolvedValue([{ role: { name: 'CUSTOMER' } }]);

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/products/${productId}/media/${mediaId}/primary`)
        .set(setCustomerAuth())
        .expect(403);

      expect(response.body).toMatchObject({ success: false, statusCode: 403 });
    });

    it('should reject media that does not belong to this product', async () => {
      prisma.productMedia.findFirst.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/products/${productId}/media/${mediaId}/primary`)
        .set(setAdminAuth())
        .expect(404);

      expect(response.body).toMatchObject({ success: false, statusCode: 404 });
    });

    it('should set media as primary and unset other primaries', async () => {
      prisma.productMedia.findFirst.mockResolvedValue(existingPrimaryMedia);
      const updated = { ...existingPrimaryMedia, isPrimary: true };
      prisma.productMedia.update.mockResolvedValue(updated);

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/products/${productId}/media/${mediaId}/primary`)
        .set(setAdminAuth())
        .expect(200);

      expect(response.body.isPrimary).toBe(true);
      expect(prisma.productMedia.updateMany).toHaveBeenCalledWith({
        where: { productId, isPrimary: true },
        data: { isPrimary: false },
      });
    });
  });

  describe('DELETE /api/v1/admin/products/:productId/media/:mediaId', () => {
    it('should reject a customer without the ADMIN role', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.findMany.mockResolvedValue([{ role: { name: 'CUSTOMER' } }]);

      const response = await request(app.getHttpServer())
        .delete(`/api/v1/admin/products/${productId}/media/${mediaId}`)
        .set(setCustomerAuth())
        .expect(403);

      expect(response.body).toMatchObject({ success: false, statusCode: 403 });
    });

    it('should reject media that does not belong to this product', async () => {
      prisma.productMedia.findFirst.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .delete(`/api/v1/admin/products/${productId}/media/${mediaId}`)
        .set(setAdminAuth())
        .expect(404);

      expect(response.body).toMatchObject({ success: false, statusCode: 404 });
    });

    it('should delete media and remove from storage', async () => {
      prisma.productMedia.findFirst.mockResolvedValue(existingPrimaryMedia);
      prisma.productMedia.delete.mockResolvedValue({ id: mediaId });

      const response = await request(app.getHttpServer())
        .delete(`/api/v1/admin/products/${productId}/media/${mediaId}`)
        .set(setAdminAuth())
        .expect(200);

      expect(response.body.deleted).toBe(true);
      expect(__mockRemove).toHaveBeenCalledWith([existingPrimaryMedia.storagePath]);
    });

    it('should promote the lowest displayOrder image to primary when the primary is deleted', async () => {
      const replacement = { ...existingSecondaryMedia, isPrimary: false };
      prisma.productMedia.findFirst.mockResolvedValue(existingPrimaryMedia); // isPrimary: true
      prisma.productMedia.delete.mockResolvedValue({ id: mediaId });
      prisma.productMedia.findFirst.mockResolvedValueOnce(existingPrimaryMedia);
      prisma.productMedia.findFirst.mockResolvedValueOnce(replacement);
      prisma.productMedia.update.mockResolvedValue({ ...replacement, isPrimary: true });

      const response = await request(app.getHttpServer())
        .delete(`/api/v1/admin/products/${productId}/media/${mediaId}`)
        .set(setAdminAuth())
        .expect(200);

      expect(response.body.deleted).toBe(true);
      expect(prisma.productMedia.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { isPrimary: true } }),
      );
    });

    it('should leave the product without a primary image when no images remain', async () => {
      prisma.productMedia.findFirst.mockResolvedValue(existingPrimaryMedia); // isPrimary: true
      prisma.productMedia.delete.mockResolvedValue({ id: mediaId });
      prisma.productMedia.findFirst.mockResolvedValueOnce(existingPrimaryMedia);
      prisma.productMedia.findFirst.mockResolvedValueOnce(null); // no remaining images

      const response = await request(app.getHttpServer())
        .delete(`/api/v1/admin/products/${productId}/media/${mediaId}`)
        .set(setAdminAuth())
        .expect(200);

      expect(response.body.deleted).toBe(true);
      expect(prisma.productMedia.update).not.toHaveBeenCalled();
    });

    it('should protect media from being deleted under a different product', async () => {
      prisma.productMedia.findFirst.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .delete(`/api/v1/admin/products/${otherProductId}/media/${mediaId}`)
        .set(setAdminAuth())
        .expect(404);

      expect(response.body).toMatchObject({ success: false, statusCode: 404 });
    });
  });
});
