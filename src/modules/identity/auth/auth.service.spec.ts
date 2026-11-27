
import { vi } from 'vitest';

import { ProfilesService } from '../profiles/profiles.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  let authService: AuthService;

  let profilesService: {
    getOrCreateProfile: ReturnType<typeof vi.fn>;
  };

  const userId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';
  const createdAt = new Date('2026-11-11T10:00:00.000Z');

  const createProfile = (roles: string[] = ['CUSTOMER']) => ({
    id: userId,
    displayName: 'Test User',
    avatarUrl: null,
    status: 'ACTIVE',
    createdAt,
    roles: roles.map((name) => ({
      role: { name },
    })),
  });

  beforeEach(() => {
    profilesService = {
      getOrCreateProfile: vi.fn(),
    };

    authService = new AuthService(
      undefined as unknown,
      profilesService as unknown as ProfilesService,
    );
  });

  it('should delegate to ProfilesService.getOrCreateProfile', async () => {
    const existingProfile = createProfile(['CUSTOMER', 'ADMIN']);
    profilesService.getOrCreateProfile.mockResolvedValue(existingProfile);

    const result = await authService.getOrCreateProfile(userId);

    expect(profilesService.getOrCreateProfile).toHaveBeenCalledWith(userId);
    expect(result).toBe(existingProfile);
  });

  it('should propagate errors from ProfilesService', async () => {
    const databaseError = new Error('Database connection failed');
    profilesService.getOrCreateProfile.mockRejectedValue(databaseError);

    await expect(
      authService.getOrCreateProfile(userId),
    ).rejects.toThrow(databaseError);
  });
});
