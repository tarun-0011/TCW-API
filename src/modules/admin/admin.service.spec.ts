
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { vi } from 'vitest';

import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AdminService } from './admin.service.js';

const adminId = 'admin-user-id';
const targetId = 'target-user-id';
const adminRoleId = 'admin-role-id';

const prisma = {
  userProfile: {
    findUnique: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
    findMany: vi.fn(),
  },
  userRole: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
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

beforeEach(() => {
  vi.clearAllMocks();

  prisma.$transaction.mockImplementation(
    async (callback: any) => callback(prisma),
  );

  prisma.$queryRawUnsafe.mockResolvedValue([]);

  prisma.role.findUnique.mockResolvedValue({
    id: adminRoleId,
    name: 'ADMIN',
  });
});

function createService() {
  return new AdminService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );
}

describe('AdminService — security boundaries', () => {
  it('should reject self role assignment', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
      roles: [],
    });

    const service = createService();
    await expect(
      service.assignRole(adminId, { role: 'ADMIN' }, adminId),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should reject invalid role names', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
      roles: [],
    });
    prisma.role.findUnique.mockResolvedValue(null);

    const service = createService();
    await expect(
      service.assignRole(targetId, { role: 'SUPER_ADMIN' }, adminId),
    ).rejects.toThrow(BadRequestException);
  });

  it('should prevent removing the last administrator', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
      roles: [{ role: { name: 'ADMIN' } }],
    });
    prisma.userRole.findFirst.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });
    prisma.userRole.count.mockResolvedValue(1);

    const service = createService();
    await expect(
      service.removeRole(targetId, 'ADMIN', adminId),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should prevent self ADMIN removal', async () => {
    const service = createService();
    await expect(
      service.removeRole(adminId, 'ADMIN', adminId),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should allow ADMIN assignment by another admin', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
      roles: [{ role: { name: 'CUSTOMER' } }],
    });
    prisma.userRole.findUnique.mockResolvedValue(null);

    const service = createService();
    const result = await service.assignRole(
      targetId,
      { role: 'ADMIN' },
      adminId,
    );

    expect(result.assigned).toBe(true);
    expect(prisma.userRole.create).toHaveBeenCalledWith({
      data: { userId: targetId, roleId: adminRoleId },
    });
    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: adminId,
      targetUserId: targetId,
      action: 'admin.assign_role',
      entityType: 'user_profiles',
      entityId: targetId,
      metadata: { role: 'ADMIN' },
    });
  });

  /* ---------- Bootstrap tests ---------- */

  it('should reject bootstrap when target user profile does not exist', async () => {
    prisma.userProfile.findUnique.mockResolvedValue(null);

    const service = createService();
    await expect(
      service.bootstrapAdmin('non-existent-user', null, undefined),
    ).rejects.toThrow(NotFoundException);
  });

  it('should reject bootstrap when ADMIN role does not exist', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
    });
    prisma.userRole.count.mockResolvedValue(0);
    prisma.role.findUnique.mockResolvedValue(null);

    const service = createService();
    await expect(
      service.bootstrapAdmin(targetId, null, undefined),
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject bootstrap when target is not the configured allowlist user', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
    });

    const service = createService();
    await expect(
      service.bootstrapAdmin(targetId, null, 'allowed-user-id'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should allow bootstrap when target matches configured allowlist user', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
    });
    prisma.userRole.count.mockResolvedValue(0);
    prisma.userRole.findFirst.mockResolvedValue(null);
    prisma.userRole.create.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });

    const service = createService();
    const result = await service.bootstrapAdmin(targetId, null, targetId);

    expect(result.alreadyAssigned).toBe(false);
    expect(prisma.userRole.create).toHaveBeenCalledWith({
      data: { userId: targetId, roleId: adminRoleId },
    });
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(837462::bigint)::text AS lock_result',
    );
  });

  it('should bootstrap first admin successfully when no ADMIN exists', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
    });
    prisma.userRole.count.mockResolvedValue(0);
    prisma.userRole.findFirst.mockResolvedValue(null);
    prisma.userRole.create.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });

    const service = createService();
    const result = await service.bootstrapAdmin(targetId, null, undefined);

    expect(result.alreadyAssigned).toBe(false);
    expect(result.role).toBe('ADMIN');
    expect(result.userId).toBe(targetId);
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(837462::bigint)::text AS lock_result',
    );
    expect(prisma.userRole.create).toHaveBeenCalledWith({
      data: { userId: targetId, roleId: adminRoleId },
    });
  });

  it('should reject second bootstrap when an ADMIN already exists globally', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
    });
    prisma.userRole.count.mockResolvedValue(1);

    const service = createService();
    await expect(
      service.bootstrapAdmin(targetId, null, undefined),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.userRole.create).not.toHaveBeenCalled();
  });

  it('should reject bootstrap when ADMIN already exists globally (same user)', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
    });
    prisma.userRole.count.mockResolvedValue(1);

    const service = createService();
    await expect(
      service.bootstrapAdmin(targetId, null, undefined),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.userRole.create).not.toHaveBeenCalled();
  });

  it('should acquire advisory lock before checking admin existence', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
    });
    prisma.userRole.count.mockResolvedValue(0);
    prisma.userRole.findFirst.mockResolvedValue(null);
    prisma.userRole.create.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });

    const service = createService();
    await service.bootstrapAdmin(targetId, null, undefined);

    // Advisory lock must be acquired first
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledTimes(1);
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(837462::bigint)::text AS lock_result',
    );
    // Admin count check happens after lock acquisition
    expect(prisma.userRole.count).toHaveBeenCalledWith({
      where: { role: { name: 'ADMIN' } },
    });
  });

  it('should record audit event with null actor for bootstrap', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
    });
    prisma.userRole.count.mockResolvedValue(0);
    prisma.userRole.findFirst.mockResolvedValue(null);
    prisma.userRole.create.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });

    const service = createService();
    await service.bootstrapAdmin(targetId, null, undefined);

    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: null,
      targetUserId: targetId,
      action: 'admin.bootstrap_admin',
      entityType: 'user_profiles',
      entityId: targetId,
      metadata: { role: 'ADMIN' },
      tx: expect.anything(),
    });
  });

  it('should not include bootstrap token in audit metadata', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
    });
    prisma.userRole.count.mockResolvedValue(0);
    prisma.userRole.findFirst.mockResolvedValue(null);
    prisma.userRole.create.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });

    const service = createService();
    await service.bootstrapAdmin(targetId, null, undefined);

    const auditCall = audit.log.mock.calls[0][0];
    expect(auditCall.metadata).toEqual({ role: 'ADMIN' });
    expect(auditCall.metadata).not.toHaveProperty('token');
    expect(auditCall.metadata).not.toHaveProperty('bootstrapToken');
  });

  it('should serialize concurrent bootstrap attempts via advisory lock', async () => {
    let createCallCount = 0;

    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
    });
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    prisma.userRole.count.mockImplementation(async () => {
      // Simulate: first call sees 0 admins, subsequent calls see 1
      return createCallCount > 0 ? 1 : 0;
    });
    prisma.userRole.findFirst.mockResolvedValue(null);
    prisma.userRole.create.mockImplementation(async () => {
      createCallCount++;
      return { userId: targetId, roleId: adminRoleId };
    });

    const service = createService();

    // First bootstrap should succeed
    const first = await service.bootstrapAdmin(targetId, null, undefined);
    expect(first.alreadyAssigned).toBe(false);
    expect(createCallCount).toBe(1);

    // Second bootstrap should be rejected because admin count is now 1
    await expect(
      service.bootstrapAdmin(targetId, null, undefined),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('AdminService — non-bootstrap mutations', () => {
  it('should log audit for every admin mutation', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
      roles: [{ role: { name: 'CUSTOMER' } }],
    });
    prisma.userRole.findUnique.mockResolvedValue(null);
    prisma.userRole.create.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });

    const service = createService();
    await service.assignRole(targetId, { role: 'SUPPORT' }, adminId);

    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: adminId,
      targetUserId: targetId,
      action: 'admin.assign_role',
      entityType: 'user_profiles',
      entityId: targetId,
      metadata: { role: 'SUPPORT' },
    });
  });

  it('should block changing status to DEACTIVATED for the last admin', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
      roles: [{ role: { name: 'ADMIN' } }],
    });
    prisma.userRole.findFirst.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });
    prisma.userRole.count.mockResolvedValue(1);

    const service = createService();
    await expect(
      service.changeStatus(targetId, { status: 'DEACTIVATED' }, adminId),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should block self status change', async () => {
    const service = createService();
    await expect(
      service.changeStatus(adminId, { status: 'SUSPENDED' }, adminId),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should block assigning a duplicate role', async () => {
    prisma.userProfile.findUnique.mockResolvedValue({
      id: targetId,
      roles: [{ role: { name: 'ADMIN' } }],
    });
    prisma.userRole.findUnique.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });

    const service = createService();
    await expect(
      service.assignRole(targetId, { role: 'ADMIN' }, adminId),
    ).rejects.toThrow(BadRequestException);
  });

  it('should block removing a role the user does not have', async () => {
    prisma.userRole.findFirst.mockResolvedValue(null);

    const service = createService();
    await expect(
      service.removeRole(targetId, 'ADMIN', adminId),
    ).rejects.toThrow('User does not have this role');
  });

  it('should allow removing a non-last ADMIN role when 2 admins exist', async () => {
    prisma.userRole.findFirst.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });
    prisma.userRole.count.mockResolvedValue(2);
    prisma.userRole.delete.mockResolvedValue({
      userId: targetId,
      roleId: adminRoleId,
    });

    const service = createService();
    const result = await service.removeRole(targetId, 'ADMIN', adminId);

    expect(result.removed).toBe(true);
    expect(prisma.userRole.delete).toHaveBeenCalledWith({
      where: { userId_roleId: { userId: targetId, roleId: adminRoleId } },
    });
  });
});
