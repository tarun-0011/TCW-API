
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';

import { AuthGuard } from './auth.guard.js';
import { SupabaseJwtVerifier } from './supabase-jwt.verifier.js';

describe('AuthGuard', () => {
  let authGuard: AuthGuard;
  let verifier: {
    verify: ReturnType<typeof vi.fn>;
  };

  const authenticatedUser = {
    id: 'e42b7af6-5567-4311-9372-fda14f10ba0f',
    email: 'test@example.com',
    supabaseRole: 'authenticated',
  };

  const createContext = (authorization?: string) => {
    const request: Record<string, unknown> = {
      headers: authorization
        ? { authorization }
        : {},
    };

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;

    return { context, request };
  };

  beforeEach(() => {
    verifier = {
      verify: vi.fn(),
    };

    authGuard = new AuthGuard(
      verifier as unknown as SupabaseJwtVerifier,
    );
  });

  it('should reject requests without a bearer token', async () => {
    const { context } = createContext();

    await expect(
      authGuard.canActivate(context),
    ).rejects.toThrow(UnauthorizedException);

    expect(verifier.verify).not.toHaveBeenCalled();
  });

  it('should reject an empty bearer token', async () => {
    const { context } = createContext('Bearer   ');

    await expect(
      authGuard.canActivate(context),
    ).rejects.toThrow(UnauthorizedException);

    expect(verifier.verify).not.toHaveBeenCalled();
  });

  it('should reject invalid tokens', async () => {
    const { context } = createContext('Bearer invalid-token');

    verifier.verify.mockRejectedValue(
      new UnauthorizedException('Invalid or expired access token'),
    );

    await expect(
      authGuard.canActivate(context),
    ).rejects.toThrow(UnauthorizedException);

    expect(verifier.verify).toHaveBeenCalledWith('invalid-token');
  });

  it('should authenticate a valid token and attach the user to the request', async () => {
    const { context, request } = createContext('Bearer valid-token');

    verifier.verify.mockResolvedValue(authenticatedUser);

    const result = await authGuard.canActivate(context);

    expect(result).toBe(true);
    expect(verifier.verify).toHaveBeenCalledWith('valid-token');
    expect(request.user).toEqual(authenticatedUser);
  });
});
