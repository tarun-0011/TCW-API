
import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { vi } from 'vitest';

import { PrismaService } from '../../../database/prisma.service.js';
import { RolesGuard } from './roles.guard.js';
import { ROLES_KEY, type AppRole } from './roles.decorator.js';

describe('RolesGuard', () => {
  let rolesGuard: RolesGuard;

  let reflector: {
    getAllAndOverride: ReturnType<typeof vi.fn>;
  };

  let prisma: {
    userRole: {
      findMany: ReturnType<typeof vi.fn>;
    };
  };

  const userId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';

  const createContext = (): ExecutionContext => {
    const request = {
      user: {
        id: userId,
        email: 'test@example.com',
        supabaseRole: 'authenticated',
      },
    };

    return {
      getHandler: vi.fn(),
      getClass: vi.fn(),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  };

  beforeEach(() => {
    reflector = {
      getAllAndOverride: vi.fn(),
    };

    prisma = {
      userRole: {
        findMany: vi.fn(),
      },
    };

    rolesGuard = new RolesGuard(
      reflector as unknown as Reflector,
      prisma as unknown as PrismaService,
    );
  });

  it('should allow access when no role requirement exists', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);

    const result = await rolesGuard.canActivate(createContext());

    expect(result).toBe(true);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(
      ROLES_KEY,
      expect.any(Array),
    );
    expect(prisma.userRole.findMany).not.toHaveBeenCalled();
  });

  it('should allow access when the user has the required role', async () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN'] satisfies AppRole[]);

    prisma.userRole.findMany.mockResolvedValue([
      { role: { name: 'ADMIN' } },
    ]);

    const result = await rolesGuard.canActivate(createContext());

    expect(result).toBe(true);
    expect(prisma.userRole.findMany).toHaveBeenCalledWith({
      where: { userId },
      select: {
        role: {
          select: {
            name: true,
          },
        },
      },
    });
  });

  it('should reject access when the user does not have the required role', async () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN'] satisfies AppRole[]);

    prisma.userRole.findMany.mockResolvedValue([]);

    await expect(
      rolesGuard.canActivate(createContext()),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should reject access when the user has a different role', async () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN'] satisfies AppRole[]);

    prisma.userRole.findMany.mockResolvedValue([
      { role: { name: 'CUSTOMER' } },
    ]);

    await expect(
      rolesGuard.canActivate(createContext()),
    ).rejects.toThrow(ForbiddenException);
  });
});
