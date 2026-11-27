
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

const adminUserId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';
const targetUserId = 'a1b2c3d4-5567-4311-9372-fda14f10ba0f';

describe('Admin bootstrap and validation (e2e)', () => {
  let app: INestApplication;

  const verify = vi.fn();

  const prisma = {
    userProfile: {
      findUnique: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    userRole: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    role: {
      findUnique: vi.fn(),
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
    id: targetUserId,
    displayName: 'Customer User',
    avatarUrl: null,
    status: 'ACTIVE',
    createdAt: new Date('2026-11-11T10:00:00.000Z'),
    roles: [{ role: { name: 'CUSTOMER' } }],
    updatedAt: new Date('2026-11-11T10:00:00.000Z'),
  };

  beforeAll(async () => {
    process.env.ADMIN_BOOTSTRAP_TOKEN = 'test-bootstrap-token';
    process.env.BOOTSTRAP_TARGET_USER_ID = targetUserId;

    verify.mockImplementation(async (token: string) => {
      if (token !== 'valid-token') {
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
    prisma.userRole.findMany.mockResolvedValue([
      { role: { name: 'ADMIN' } },
    ]);
    prisma.role.findUnique.mockResolvedValue({
      id: 'admin-role-id',
      name: 'ADMIN',
    });
    prisma.userRole.count.mockResolvedValue(0);
    prisma.$transaction.mockImplementation(
      async (callback: any) => callback(prisma),
    );
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    audit.log.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/v1/admin/bootstrap', () => {
    it('should reject missing bootstrap token header', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/bootstrap')
        .send({ userId: targetUserId })
        .expect(403);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 403,
      });
    });

    it('should reject wrong bootstrap token', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/bootstrap')
        .set('x-admin-bootstrap-token', 'wrong-token')
        .send({ userId: targetUserId })
        .expect(403);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 403,
      });
    });

    it('should bootstrap admin with valid token when no admin exists', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.count.mockResolvedValue(0);
      prisma.userRole.findFirst.mockResolvedValue(null);
      prisma.userRole.create.mockResolvedValue({
        userId: targetUserId,
        roleId: 'admin-role-id',
      });
      prisma.$queryRawUnsafe.mockResolvedValue([]);

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/bootstrap')
        .set('x-admin-bootstrap-token', 'test-bootstrap-token')
        .send({ userId: targetUserId })
        .expect(201);

      expect(response.body).toMatchObject({
        userId: targetUserId,
        role: 'ADMIN',
        alreadyAssigned: false,
      });
      expect(prisma.userRole.create).toHaveBeenCalledWith({
        data: { userId: targetUserId, roleId: 'admin-role-id' },
      });
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        'SELECT pg_advisory_xact_lock(837462::bigint)::text AS lock_result',
      );
      expect(audit.log).toHaveBeenCalledWith({
        actorUserId: null,
        targetUserId,
        action: 'admin.bootstrap_admin',
        entityType: 'user_profiles',
        entityId: targetUserId,
        metadata: { role: 'ADMIN' },
        tx: expect.anything(),
      });
    });

    it('should reject bootstrap when an admin already exists', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.count.mockResolvedValue(1);
      prisma.userRole.findFirst.mockResolvedValue({
        userId: targetUserId,
        roleId: 'admin-role-id',
      });

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/bootstrap')
        .set('x-admin-bootstrap-token', 'test-bootstrap-token')
        .send({ userId: targetUserId })
        .expect(403);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 403,
      });
      expect(prisma.userRole.create).not.toHaveBeenCalled();
    });

    it('should reject bootstrap when target does not match configured target', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(customerProfile);
      prisma.userRole.count.mockResolvedValue(0);
      prisma.$queryRawUnsafe.mockResolvedValue([]);

      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/bootstrap')
        .set('x-admin-bootstrap-token', 'test-bootstrap-token')
        .send({ userId: 'a1b2c3d4-5567-4311-9372-fda14f10ba99' })
        .expect(403);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 403,
      });
      expect(prisma.userRole.create).not.toHaveBeenCalled();
    });

    it('should reject missing userId in bootstrap request', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/bootstrap')
        .set('x-admin-bootstrap-token', 'test-bootstrap-token')
        .send({})
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 400,
      });
    });

    it('should reject invalid UUID in bootstrap request', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/bootstrap')
        .set('x-admin-bootstrap-token', 'test-bootstrap-token')
        .send({ userId: 'not-a-uuid' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 400,
      });
    });
  });

  describe('GET /api/v1/admin/users/:id — UUID validation', () => {
    it('should reject a non-UUID id parameter', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/admin/users/not-a-uuid')
        .set('Authorization', 'Bearer valid-token')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 400,
      });
    });

    it('should accept a valid UUID id parameter', async () => {
      prisma.userProfile.findUnique.mockImplementation(({ where }: any) => {
        if (where.id === adminUserId) {
          return Promise.resolve(adminProfile);
        }
        if (where.id === targetUserId) {
          return Promise.resolve(customerProfile);
        }
        return Promise.resolve(null);
      });
      prisma.userRole.findMany.mockResolvedValue([
        { role: { name: 'ADMIN' } },
      ]);

      const response = await request(app.getHttpServer())
        .get(`/api/v1/admin/users/${targetUserId}`)
        .set('Authorization', 'Bearer valid-token')
        .expect(200);

      expect(response.body.id).toBe(targetUserId);
    });
  });

  describe('DELETE /api/v1/admin/users/:id/roles/:role — role validation', () => {
    it('should reject an invalid role parameter', async () => {
      const response = await request(app.getHttpServer())
        .delete(
          `/api/v1/admin/users/${targetUserId}/roles/SUPER_ADMIN`,
        )
        .set('Authorization', 'Bearer valid-token')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 400,
      });
    });

    it('should accept a valid role parameter', async () => {
      prisma.userRole.count.mockResolvedValue(2);
      prisma.userRole.findFirst.mockResolvedValue({
        userId: targetUserId,
        roleId: 'admin-role-id',
      });
      prisma.userRole.delete.mockResolvedValue({
        userId: targetUserId,
        roleId: 'admin-role-id',
      });

      const response = await request(app.getHttpServer())
        .delete(`/api/v1/admin/users/${targetUserId}/roles/ADMIN`)
        .set('Authorization', 'Bearer valid-token')
        .expect(200);

      expect(response.body.removed).toBe(true);
    });
  });

  describe('PATCH /api/v1/admin/users/:id/status — self-change protection', () => {
    it('should reject changing own account status', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/api/v1/admin/users/${adminUserId}/status`)
        .set('Authorization', 'Bearer valid-token')
        .send({ status: 'SUSPENDED' })
        .expect(403);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 403,
      });
    });
  });
});
