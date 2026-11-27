import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { vi } from 'vitest';

import { ActiveAccountGuard } from './active-account.guard.js';
import { PrismaService } from '../../../database/prisma.service.js';

describe('ActiveAccountGuard', () => {
  let guard: ActiveAccountGuard;

  let prisma: {
    userProfile: {
      findUnique: ReturnType<typeof vi.fn>;
    };
  };

  const userId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';

  const createContext = () => {
    const request = {
      user: {
        id: userId,
        email: 'test@example.com',
        supabaseRole: 'authenticated',
      },
    };

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;

    return { context };
  };

  beforeEach(() => {
    prisma = {
      userProfile: {
        findUnique: vi.fn(),
      },
    };

    guard = new ActiveAccountGuard(
      prisma as unknown as PrismaService,
    );
  });

  it('should allow an active account', async () => {
    const { context } = createContext();

    prisma.userProfile.findUnique.mockResolvedValue({
      status: 'ACTIVE',
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);

    expect(prisma.userProfile.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: userId },
      }),
    );
  });

  it('should reject a user without a profile', async () => {
    const { context } = createContext();

    prisma.userProfile.findUnique.mockResolvedValue(null);

    await expect(
      guard.canActivate(context),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should reject a suspended account', async () => {
    const { context } = createContext();

    prisma.userProfile.findUnique.mockResolvedValue({
      status: 'SUSPENDED',
    });

    await expect(
      guard.canActivate(context),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should reject a deactivated account', async () => {
    const { context } = createContext();

    prisma.userProfile.findUnique.mockResolvedValue({
      status: 'DEACTIVATED',
    });

    await expect(
      guard.canActivate(context),
    ).rejects.toThrow(ForbiddenException);
  });
});