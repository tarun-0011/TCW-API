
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

vi.mock('@supabase/supabase-js', () => {
  const mockCreateClient = vi.fn(() => ({
    storage: vi.fn(() => ({
      createSignedUploadUrl: vi.fn(),
      list: vi.fn(),
      remove: vi.fn(),
    })),
  }));
  return { createClient: mockCreateClient };
});

const adminUserId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';

const variant25 = {
  id: '22222222-2222-2222-2222-222222222225',
  sku: 'TCW-SAR-aaaa1111',
  name: 'Marigold Silk Saree',
  price: 12800,
  compareAtPrice: 15000,
  attributes: { fabric: 'Silk', colour: 'Marigold' },
  isActive: true,
  quantity: 25,
  lowStockThreshold: 5,
  mediaCount: 1,
  media: [],
  inventory: { quantity: 25, lowStockThreshold: 5 },
};

const productWithQty25 = {
  id: '11111111-1111-1111-1111-111111111125',
  name: 'Marigold Silk Saree',
  slug: 'marigold-silk-saree',
  description: 'A warm celebratory drape.',
  categoryId: 'cat-1',
  subcategoryId: 'sub-1',
  sellingPrice: '12800.00',
  compareAtPrice: '15000.00',
  attributes: { fabric: 'Silk', colour: 'Marigold' },
  status: 'ACTIVE',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  category: { id: 'cat-1', name: 'Silk Sarees' },
  subcategory: { id: 'sub-1', name: 'Border Work' },
  variants: [variant25],
  media: [
    {
      id: '33333333-3333-3333-3333-333333333325',
      storagePath: 'products/prod-qty-25/primary.jpg',
      mediaType: 'image',
      displayOrder: 0,
      isPrimary: true,
      variantId: null,
    },
  ],
};

const productWithQty0 = {
  ...productWithQty25,
  id: '11111111-1111-1111-1111-111111111100',
  slug: 'out-of-stock-saree',
  name: 'Out of Stock Saree',
  variants: [
    {
      ...variant25,
      id: '22222222-2222-2222-2222-222222222200',
      quantity: 0,
      inventory: { quantity: 0, lowStockThreshold: 5 },
    },
  ],
};

const productWithNullQty = {
  ...productWithQty25,
  id: '11111111-1111-1111-1111-111111111101',
  slug: 'null-qty-saree',
  name: 'Null Qty Saree',
  variants: [
    {
      ...variant25,
      id: '22222222-2222-2222-2222-222222222201',
      quantity: null,
      lowStockThreshold: null,
      inventory: { quantity: null, lowStockThreshold: null },
    },
  ],
};

describe('Admin product inventory hydration (e2e)', () => {
  let app: INestApplication;

  const verify = vi.fn();

  const prisma = {
    product: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    productVariant: {
      update: vi.fn(),
    },
    inventory: {
      upsert: vi.fn(),
    },
    category: {
      findUnique: vi.fn(),
    },
    subcategory: {
      findUnique: vi.fn(),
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

  beforeAll(async () => {
    process.env.ADMIN_BOOTSTRAP_TOKEN = 'test-bootstrap-token';
    process.env.BOOTSTRAP_TARGET_USER_ID = adminUserId;
    process.env.SUPABASE_URL = 'https://test.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
    process.env.SUPABASE_STORAGE_BUCKET = 'product-media';
    process.env.CORS_ORIGIN = 'http://localhost:3000';

    verify.mockImplementation(async (token: string) => {
      if (token !== 'valid-admin-token') {
        throw new UnauthorizedException('Invalid or expired access token');
      }
      return {
        id: adminUserId,
        email: 'admin@example.com',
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
    vi.clearAllMocks();

    prisma.userProfile.findUnique.mockResolvedValue(adminProfile);
    prisma.userRole.findMany.mockResolvedValue([{ role: { name: 'ADMIN' } }]);
    prisma.role.findUnique.mockResolvedValue({ id: 'admin-role-id', name: 'ADMIN' });
    audit.log.mockResolvedValue(undefined);
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    prisma.category.findUnique.mockResolvedValue({ id: 'cat-1', name: 'Silk Sarees' });
    prisma.subcategory.findUnique.mockResolvedValue({ id: 'sub-1', name: 'Border Work', categoryId: 'cat-1' });

    // findUnique: return product when looked up by id; null when looked up by
    // a slug that is not the product's own slug (avoids false conflict errors)
    prisma.product.findUnique.mockImplementation(({ where }: any) => {
      if (where && where.id) {
        if (where.id === productWithQty25.id) return productWithQty25;
        if (where.id === productWithQty0.id) return productWithQty0;
        if (where.id === productWithNullQty.id) return productWithNullQty;
        return null;
      }
      if (where && where.slug) {
        return null;
      }
      return null;
    });
  });

  const setAdminAuth = () => ({ Authorization: 'Bearer valid-admin-token' });

  describe('GET /api/v1/admin/products/:id — inventory hydration', () => {
    it('returns quantity 25 for a product with stock 25', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/admin/products/11111111-1111-1111-1111-111111111125')
        .set(setAdminAuth())
        .expect(200);

      expect(response.body.quantity).toBe(25);
      expect(response.body.lowStockThreshold).toBe(5);
    });

    it('returns quantity 0 for a product with stock 0', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/admin/products/11111111-1111-1111-1111-111111111100')
        .set(setAdminAuth())
        .expect(200);

      expect(response.body.quantity).toBe(0);
    });

    it('returns null quantity when inventory cannot be determined', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/admin/products/11111111-1111-1111-1111-111111111101')
        .set(setAdminAuth())
        .expect(200);

      expect(response.body.quantity).toBeNull();
      expect(response.body.lowStockThreshold).toBeNull();
    });
  });

  describe('PATCH /api/v1/admin/products/:id — inventory preservation', () => {
    const updatePayload = {
      name: 'Updated Name',
      slug: 'updated-name',
      sellingPrice: '13000.00',
      status: 'ACTIVE',
    };

    it('does not touch inventory when only the name is changed (quantity 25 preserved)', async () => {
      prisma.product.update.mockResolvedValue(productWithQty25);
      prisma.productVariant.update.mockResolvedValue(variant25);

      await request(app.getHttpServer())
        .patch('/api/v1/admin/products/11111111-1111-1111-1111-111111111125')
        .set(setAdminAuth())
        .send(updatePayload)
        .expect(200);

      expect(prisma.inventory.upsert).not.toHaveBeenCalled();
    });

    it('does not touch inventory when only the price is changed (quantity 25 preserved)', async () => {
      prisma.product.update.mockResolvedValue(productWithQty25);
      prisma.productVariant.update.mockResolvedValue(variant25);

      await request(app.getHttpServer())
        .patch('/api/v1/admin/products/11111111-1111-1111-1111-111111111125')
        .set(setAdminAuth())
        .send({ ...updatePayload, sellingPrice: '14000.00' })
        .expect(200);

      expect(prisma.inventory.upsert).not.toHaveBeenCalled();
    });

    it('updates quantity from 25 to 10 when explicitly changed', async () => {
      prisma.product.update.mockResolvedValue({ ...productWithQty25, name: 'Updated' });
      prisma.productVariant.update.mockResolvedValue(variant25);
      prisma.inventory.upsert.mockResolvedValue({
        id: 'inv-1',
        variantId: variant25.id,
        quantity: 10,
        lowStockThreshold: 5,
        updatedAt: new Date(),
      });

      const response = await request(app.getHttpServer())
        .patch('/api/v1/admin/products/11111111-1111-1111-1111-111111111125')
        .set(setAdminAuth())
        .send({ ...updatePayload, quantity: 10 })
        .expect(200);

      expect(prisma.inventory.upsert).toHaveBeenCalledWith({
        where: { variantId: variant25.id },
        update: { quantity: 10, lowStockThreshold: undefined },
        create: { variantId: variant25.id, quantity: 10, lowStockThreshold: 0 },
      });
    });

    it('does not touch inventory when quantity cannot be determined (null)', async () => {
      await request(app.getHttpServer())
        .patch('/api/v1/admin/products/11111111-1111-1111-1111-111111111101')
        .set(setAdminAuth())
        .send(updatePayload)
        .expect(200);

      expect(prisma.inventory.upsert).not.toHaveBeenCalled();
    });
  });
});
