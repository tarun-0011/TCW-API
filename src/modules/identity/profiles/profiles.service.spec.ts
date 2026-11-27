
import {
  ForbiddenException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { vi } from 'vitest';

import { PrismaService } from '../../../database/prisma.service.js';
import { ProfilesService } from './profiles.service.js';

const userId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';
const createdAt = new Date('2026-11-11T10:00:00.000Z');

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
    update: vi.fn(),
  },
};

beforeEach(() => {
  tx.userProfile.findUnique.mockReset();
  tx.userProfile.create.mockReset();
  prisma.$transaction.mockReset();
  prisma.userProfile.findUnique.mockReset();
  prisma.userProfile.update.mockReset();

  prisma.$transaction.mockImplementation(
    async (callback: any) => callback(tx),
  );
});

function createService() {
  return new ProfilesService(prisma as unknown as PrismaService);
}

const existingProfile = {
  id: userId,
  displayName: 'Test',
  avatarUrl: null,
  status: 'ACTIVE',
  createdAt,
  roles: [{ role: { name: 'CUSTOMER' } }],
};

describe('ProfilesService', () => {
  it('should return a profile for an existing user', async () => {
    prisma.userProfile.findUnique.mockResolvedValue(existingProfile);

    const service = createService();
    const result = await service.getProfile(userId);

    expect(result.id).toBe(userId);
    expect(result.roles).toEqual(['CUSTOMER']);
  });

  it('should throw NotFound when profile does not exist', async () => {
    prisma.userProfile.findUnique.mockResolvedValue(null);

    const service = createService();
    await expect(service.getProfile(userId)).rejects.toThrow(NotFoundException);
  });

  it('should update permitted fields only', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: userId,
      status: 'ACTIVE',
    });
    prisma.userProfile.update.mockResolvedValue({
      ...existingProfile,
      displayName: 'New Name',
    });

    const service = createService();
    const result = await service.updateProfile(userId, {
      displayName: 'New Name',
    });

    expect(prisma.userProfile.update).toHaveBeenCalledWith({
      where: { id: userId },
      data: { displayName: 'New Name' },
      include: expect.anything(),
    });
    expect(result.displayName).toBe('New Name');
  });

  it('should reject updates for a suspended account', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: userId,
      status: 'SUSPENDED',
    });

    const service = createService();
    await expect(
      service.updateProfile(userId, { displayName: 'New Name' }),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.userProfile.update).not.toHaveBeenCalled();
  });

  it('should provision and return a new customer profile', async () => {
    tx.userProfile.findUnique.mockResolvedValue(null);
    tx.userProfile.create.mockResolvedValue(existingProfile);

    const service = createService();
    const result = await service.getOrCreateProfile(userId);

    expect(tx.userProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id: userId,
          customerCode: expect.stringMatching(/^TCW-[A-Z0-9]{6}$/),
          roles: {
            create: {
              role: { connect: { name: 'CUSTOMER' } },
            },
          },
        }),
        include: expect.anything(),
      }),
    );
    expect(result.id).toBe(userId);
    expect(result.roles).toEqual(['CUSTOMER']);
  });

  it('should return existing profile without creating another one', async () => {
    tx.userProfile.findUnique.mockResolvedValue({
      ...existingProfile,
      customerCode: 'TCW-EXIST12',
      roles: [
        { role: { name: 'CUSTOMER' } },
        { role: { name: 'ADMIN' } },
      ],
    });

    const service = createService();
    const result = await service.getOrCreateProfile(userId);

    expect(tx.userProfile.create).not.toHaveBeenCalled();
    expect(result.roles).toEqual(['CUSTOMER', 'ADMIN']);
    expect(result.customerCode).toBe('TCW-EXIST12');
  });

  it('should recover when concurrent creation causes P2002', async () => {
    tx.userProfile.findUnique.mockResolvedValue(null);

    const conflictError = Object.assign(
      new Error('Unique constraint failed'),
      { code: 'P2002' },
    );
    tx.userProfile.create.mockRejectedValue(conflictError);
    prisma.userProfile.findUnique.mockResolvedValue(existingProfile);

    const service = createService();
    const result = await service.getOrCreateProfile(userId);

    expect(result.id).toBe(userId);
    expect(result.roles).toEqual(['CUSTOMER']);
  });

  it('should throw internal server error if profile recovery fails', async () => {
    tx.userProfile.findUnique.mockResolvedValue(null);

    const conflictError = Object.assign(
      new Error('Unique constraint failed'),
      { code: 'P2002' },
    );
    tx.userProfile.create.mockRejectedValue(conflictError);
    prisma.userProfile.findUnique.mockResolvedValue(null);

    const service = createService();
    await expect(
      service.getOrCreateProfile(userId),
    ).rejects.toThrow(InternalServerErrorException);
  });
});
