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
const customerUserId = 'a1b2c3d4-5567-4311-9372-fda14f10ba0f';

describe('Category endpoints (e2e)', () => {
  let app: INestApplication;

  const verify = vi.fn();

  const prisma = {
    category: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    product: {
      count: vi.fn(),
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
    vi.clearAllMocks();

    prisma.userProfile.findUnique.mockResolvedValue(adminProfile);
    prisma.userRole.findMany.mockResolvedValue([{ role: { name: 'ADMIN' } }]);
    prisma.role.findUnique.mockResolvedValue({ id: 'admin-role-id', name: 'ADMIN' });
    audit.log.mockResolvedValue(undefined);
    prisma.$queryRawUnsafe.mockResolvedValue([]);
  });

  const setAdminAuth = () => ({ Authorization: 'Bearer valid-admin-token' });
  const setCustomerAuth = () => ({ Authorization: 'Bearer valid-customer-token' });

  describe('POST /api/v1/admin/categories', () => {
    it('should reject requests without an access token', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/categories')
        .send({ name: 'Sarees', slug: 'sarees' })
        .expect(401);

      expect(response.body).toMatchObject({ success: false, statusCode: 401 });
    });

    it('should reject a customer without the ADMIN role', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.findMany.mockResolvedValue([{ role: { name: 'CUSTOMER' } }]);

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/categories')
        .set(setCustomerAuth())
        .send({ name: 'Sarees', slug: 'sarees' })
        .expect(403);

      expect(response.body).toMatchObject({ success: false, statusCode: 403 });
    });

    it('should create a valid category with all fields', async () => {
      const created = {
        id: 'cat-1',
        name: 'Sarees',
        slug: 'sarees',
        description: 'Traditional sarees',
        isActive: true,
        sortOrder: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      prisma.category.findUnique.mockResolvedValue(null);
      prisma.category.create.mockResolvedValue(created);

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/categories')
        .set(setAdminAuth())
        .send({ name: 'Sarees', slug: 'sarees', description: 'Traditional sarees' })
        .expect(201);

      expect(response.body.name).toBe('Sarees');
      expect(response.body.slug).toBe('sarees');
      expect(response.body.description).toBe('Traditional sarees');
      expect(prisma.category.create).toHaveBeenCalledWith({
        data: {
          name: 'Sarees',
          slug: 'sarees',
          description: 'Traditional sarees',
          isActive: true,
          sortOrder: 0,
        },
      });
    });

    it('should create a category without description (omitted from body)', async () => {
      const created = {
        id: 'cat-2',
        name: 'Silk Sarees',
        slug: 'silk-sarees',
        description: null,
        isActive: true,
        sortOrder: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      prisma.category.findUnique.mockResolvedValue(null);
      prisma.category.create.mockResolvedValue(created);

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/categories')
        .set(setAdminAuth())
        .send({ name: 'Silk Sarees', slug: 'silk-sarees' })
        .expect(201);

      expect(response.body.name).toBe('Silk Sarees');
      expect(response.body.slug).toBe('silk-sarees');
      expect(prisma.category.create).toHaveBeenCalledWith({
        data: {
          name: 'Silk Sarees',
          slug: 'silk-sarees',
          description: null,
          isActive: true,
          sortOrder: 0,
        },
      });
    });

    it('should reject duplicate slug', async () => {
      prisma.category.findUnique.mockResolvedValue({
        id: 'existing',
        name: 'Existing',
        slug: 'sarees',
      });

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/categories')
        .set(setAdminAuth())
        .send({ name: 'Sarees', slug: 'sarees' })
        .expect(409);

      expect(response.body).toMatchObject({ success: false, statusCode: 409 });
    });
  });
});
