
import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { ThrottlerGuard } from '@nestjs/throttler';

import { AppModule } from '../src/app.module.js';
import { ApiExceptionFilter } from '../src/common/filters/api-exception.filter.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { SupabaseJwtVerifier } from '../src/modules/identity/auth/supabase-jwt.verifier.js';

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

const ACTIVE_PRODUCT = {
  id: 'prod-active',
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
  variants: [{ id: 'variant-1', isActive: true, inventory: { quantity: 5 } }],
  media: [
    {
      id: 'media-1',
      storagePath: 'products/prod-active/primary.jpg',
      mediaType: 'image',
      displayOrder: 0,
      isPrimary: true,
      variantId: null,
    },
    {
      id: 'media-2',
      storagePath: 'products/prod-active/gallery-1.jpg',
      mediaType: 'image',
      displayOrder: 1,
      isPrimary: false,
      variantId: null,
    },
  ],
};

const DRAFT_PRODUCT = {
  ...ACTIVE_PRODUCT,
  id: 'prod-draft',
  slug: 'draft-saree',
  status: 'DRAFT',
  variants: [],
  media: [],
};

const OUT_OF_STOCK_PRODUCT = {
  ...ACTIVE_PRODUCT,
  id: 'prod-oos',
  slug: 'out-of-stock-saree',
  variants: [{ id: 'variant-oos', isActive: true, inventory: { quantity: 0 } }],
};

const CATEGORY = {
  id: 'cat-1',
  name: 'Silk Sarees',
  slug: 'silk-sarees',
  description: 'Traditional silk sarees',
  isActive: true,
  sortOrder: 0,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  subcategories: [
    {
      id: 'sub-1',
      name: 'Border Work',
      slug: 'border-work',
      description: null,
      categoryId: 'cat-1',
      isActive: true,
      sortOrder: 0,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  ],
  _count: { products: 1 },
};

describe('Customer product APIs (e2e)', () => {
  let app: INestApplication<App>;

  const prisma = {
    product: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
    },
    $transaction: vi.fn(async (callbacks: Array<Promise<unknown>>) =>
      Promise.all(callbacks),
    ),
    category: {
      findMany: vi.fn(),
    },
  };

  beforeAll(async () => {
    process.env.ADMIN_BOOTSTRAP_TOKEN = 'test-bootstrap-token';
    process.env.BOOTSTRAP_TARGET_USER_ID =
      '651aadea-25c1-47f9-ac44-68fa7a5d0b33';
    process.env.SUPABASE_URL = 'https://test.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
    process.env.SUPABASE_STORAGE_BUCKET = 'product-media';
    process.env.CORS_ORIGIN = 'http://localhost:3000';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SupabaseJwtVerifier)
      .useValue({ verify: vi.fn() })
      .overrideProvider(PrismaService)
      .useValue(prisma)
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
  });

  describe('GET /api/v1/products', () => {
    it('returns only ACTIVE products, paginated, without auth', async () => {
      prisma.product.findMany.mockResolvedValue([ACTIVE_PRODUCT]);
      prisma.product.count.mockResolvedValue(1);

      const response = await request(app.getHttpServer())
        .get('/api/v1/products')
        .expect(200);

      expect(response.body.success).toBeUndefined();
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].id).toBe('prod-active');
      expect(response.body.data[0].status).toBeUndefined();
      expect(response.body.meta).toEqual({ page: 1, limit: 20, total: 1 });
      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'ACTIVE' },
        }),
      );
    });

    it('excludes DRAFT products', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      prisma.product.count.mockResolvedValue(0);

      await request(app.getHttpServer()).get('/api/v1/products').expect(200);

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: 'ACTIVE' }),
        }),
      );
    });

    it('supports search', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      prisma.product.count.mockResolvedValue(0);

      await request(app.getHttpServer())
        .get('/api/v1/products?search=marigold')
        .expect(200);

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { name: { contains: 'marigold', mode: 'insensitive' } },
              { slug: { contains: 'marigold', mode: 'insensitive' } },
            ],
          }),
        }),
      );
    });

    it('supports category and subcategory filtering', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      prisma.product.count.mockResolvedValue(0);

      await request(app.getHttpServer())
        .get('/api/v1/products?categoryId=cat-1&subcategoryId=sub-1')
        .expect(200);

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            categoryId: 'cat-1',
            subcategoryId: 'sub-1',
          }),
        }),
      );
    });

    it('supports inStock filtering', async () => {
      prisma.product.findMany.mockResolvedValue([ACTIVE_PRODUCT]);
      prisma.product.count.mockResolvedValue(1);

      await request(app.getHttpServer())
        .get('/api/v1/products?inStock=true')
        .expect(200);

      const call = prisma.product.findMany.mock.calls[0][0];
      expect(call.where.status).toBe('ACTIVE');
      expect(call.where.variants).toEqual({
        some: {
          isActive: true,
          inventory: { quantity: { gt: 0 } },
        },
      });
    });

    it('supports sorting', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      prisma.product.count.mockResolvedValue(0);

      await request(app.getHttpServer())
        .get('/api/v1/products?sort=sellingPrice&order=asc')
        .expect(200);

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { sellingPrice: 'asc' },
        }),
      );
    });

    it('returns primary image URL on the list', async () => {
      prisma.product.findMany.mockResolvedValue([ACTIVE_PRODUCT]);
      prisma.product.count.mockResolvedValue(1);

      const response = await request(app.getHttpServer())
        .get('/api/v1/products')
        .expect(200);

      expect(response.body.data[0].primaryImageUrl).toContain(
        'https://test.supabase.co/storage/v1/object/public/product-media/products/prod-active/primary.jpg',
      );
    });

    it('reports stock availability', async () => {
      prisma.product.findMany.mockResolvedValue([OUT_OF_STOCK_PRODUCT]);
      prisma.product.count.mockResolvedValue(1);

      const response = await request(app.getHttpServer())
        .get('/api/v1/products')
        .expect(200);

      expect(response.body.data[0].totalStock).toBe(0);
      expect(response.body.data[0].inStock).toBe(false);
    });
  });

  describe('GET /api/v1/products/:slug', () => {
    it('returns the ACTIVE product detail without auth', async () => {
      prisma.product.findUnique.mockResolvedValue(ACTIVE_PRODUCT);

      const response = await request(app.getHttpServer())
        .get('/api/v1/products/marigold-silk-saree')
        .expect(200);

      expect(response.body.id).toBe('prod-active');
      expect(response.body.slug).toBe('marigold-silk-saree');
      expect(response.body.sellingPrice).toBe(12800);
      expect(response.body.compareAtPrice).toBe(15000);
      expect(response.body.totalStock).toBe(5);
      expect(response.body.inStock).toBe(true);
      expect(response.body.primaryImage.url).toContain('primary.jpg');
      expect(response.body.gallery).toHaveLength(2);
      expect(response.body.category).toBe('Silk Sarees');
      expect(response.body.subcategory).toBe('Border Work');
    });

    it('returns 404 for a DRAFT product slug', async () => {
      prisma.product.findUnique.mockResolvedValue(DRAFT_PRODUCT);

      await request(app.getHttpServer())
        .get('/api/v1/products/draft-saree')
        .expect(404);
    });

    it('returns 404 for an unknown slug', async () => {
      prisma.product.findUnique.mockResolvedValue(null);

      await request(app.getHttpServer())
        .get('/api/v1/products/does-not-exist')
        .expect(404);
    });

    it('reports out-of-stock on the detail page', async () => {
      prisma.product.findUnique.mockResolvedValue(OUT_OF_STOCK_PRODUCT);

      const response = await request(app.getHttpServer())
        .get('/api/v1/products/out-of-stock-saree')
        .expect(200);

      expect(response.body.totalStock).toBe(0);
      expect(response.body.inStock).toBe(false);
    });
  });

  describe('GET /api/v1/categories', () => {
    it('returns active categories with active subcategories', async () => {
      prisma.category.findMany.mockResolvedValue([CATEGORY]);

      const response = await request(app.getHttpServer())
        .get('/api/v1/categories')
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].id).toBe('cat-1');
      expect(response.body.data[0].name).toBe('Silk Sarees');
      expect(response.body.data[0].subcategories).toHaveLength(1);
      expect(response.body.data[0].subcategories[0].name).toBe('Border Work');
    });
  });

  describe('Customer endpoints are read-only', () => {
    it('POST /api/v1/products is not available (404)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/products')
        .send({ name: 'X' })
        .expect(404);
    });

    it('PATCH /api/v1/products/:id is not available (404)', async () => {
      await request(app.getHttpServer())
        .patch('/api/v1/products/prod-active')
        .send({ name: 'X' })
        .expect(404);
    });

    it('DELETE /api/v1/products/:id is not available (404)', async () => {
      await request(app.getHttpServer())
        .delete('/api/v1/products/prod-active')
        .expect(404);
    });
  });
});
