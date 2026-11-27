
import { Test, type TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import request from 'supertest';
import { vi } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { ApiExceptionFilter } from '../src/common/filters/api-exception.filter.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { SupabaseJwtVerifier } from '../src/modules/identity/auth/supabase-jwt.verifier.js';

describe('Authentication API (e2e)', () => {
  let app: INestApplication;

  const userId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';

  const authenticatedUser = {
    id: userId,
    email: 'test@example.com',
    phone: undefined,
    supabaseRole: 'authenticated',
  };

  const verify = vi.fn();

  const tx = {
    userProfile: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  };

  const prisma = {
    $transaction: vi.fn(),
    userProfile: {
      findUnique: vi.fn(),
    },
    userRole: {
      findMany: vi.fn(),
    },
  };

  const profile = {
    id: userId,
    displayName: 'Test User',
    avatarUrl: null,
    status: 'ACTIVE',
    createdAt: new Date('2026-11-11T10:00:00.000Z'),
    roles: [
      {
        role: {
          name: 'CUSTOMER',
        },
      },
    ],
  };

  beforeAll(async () => {
    verify.mockImplementation(async (token: string) => {
      if (token !== 'valid-token') {
        throw new UnauthorizedException('Invalid or expired access token');
      }

      return authenticatedUser;
    });

    prisma.$transaction.mockImplementation(
      async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SupabaseJwtVerifier)
      .useValue({ verify })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');

    app.useGlobalFilters(new ApiExceptionFilter());

    await app.init();
  });

  beforeEach(() => {
    verify.mockClear();

    tx.userProfile.findUnique.mockReset();
    tx.userProfile.create.mockReset();

    prisma.userProfile.findUnique.mockReset();
    prisma.userRole.findMany.mockReset();

    prisma.userProfile.findUnique.mockResolvedValue({
      status: 'ACTIVE',
    });

    prisma.userRole.findMany.mockResolvedValue([
      { role: { name: 'CUSTOMER' } },
    ]);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /api/v1/auth/identity', () => {
    it('should reject requests without an access token', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/auth/identity')
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
        path: '/api/v1/auth/identity',
      });

      expect(verify).not.toHaveBeenCalled();
    });

    it('should return the authenticated user identity', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/auth/identity')
        .set('Authorization', 'Bearer valid-token')
        .expect(200);

      expect(response.body).toEqual({
        authenticated: true,
        userId,
        email: 'test@example.com',
        phone: null,
      });
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('should provision and return a new customer profile', async () => {
      tx.userProfile.findUnique.mockResolvedValue(null);
      tx.userProfile.create.mockResolvedValue(profile);

      const response = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer valid-token')
        .expect(200);

      expect(tx.userProfile.create).toHaveBeenCalled();

      expect(response.body).toMatchObject({
        id: userId,
        displayName: 'Test User',
        status: 'ACTIVE',
        roles: ['CUSTOMER'],
      });
    });
  });

  describe('GET /api/v1/auth/protected-test', () => {
    it('should reject a suspended account', async () => {
      prisma.userProfile.findUnique.mockResolvedValue({
        status: 'SUSPENDED',
      });

      const response = await request(app.getHttpServer())
        .get('/api/v1/auth/protected-test')
        .set('Authorization', 'Bearer valid-token')
        .expect(403);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 403,
      });
    });
  });

  describe('GET /api/v1/auth/admin-test', () => {
    it('should reject a customer without the ADMIN role', async () => {
      prisma.userRole.findMany.mockResolvedValue([
        { role: { name: 'CUSTOMER' } },
      ]);

      const response = await request(app.getHttpServer())
        .get('/api/v1/auth/admin-test')
        .set('Authorization', 'Bearer valid-token')
        .expect(403);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 403,
      });
    });

    it('should allow a user with the ADMIN role', async () => {
      prisma.userRole.findMany.mockResolvedValue([
        { role: { name: 'ADMIN' } },
      ]);

      const response = await request(app.getHttpServer())
        .get('/api/v1/auth/admin-test')
        .set('Authorization', 'Bearer valid-token')
        .expect(200);

      expect(response.body).toEqual({
        message: 'Admin access granted',
      });
    });
  });
});
