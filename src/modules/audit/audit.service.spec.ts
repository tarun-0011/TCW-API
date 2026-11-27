
import { vi } from 'vitest';

import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from './audit.service.js';

const prisma = {
  auditLog: {
    create: vi.fn(),
  },
};

const audit = new AuditService(
  prisma as unknown as PrismaService,
);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('AuditService — field mappings and transaction support', () => {
  it('should create audit log with all field mappings', async () => {
    prisma.auditLog.create.mockResolvedValue({
      id: 'audit-id',
      actor_user_id: 'actor-id',
      target_user_id: 'target-id',
      action: 'admin.test_action',
      entity_type: 'user_profiles',
      entity_id: 'entity-id',
      metadata: { key: 'value' },
      created_at: new Date(),
    });

    await audit.log({
      actorUserId: 'actor-id',
      targetUserId: 'target-id',
      action: 'admin.test_action',
      entityType: 'user_profiles',
      entityId: 'entity-id',
      metadata: { key: 'value' },
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorUserId: 'actor-id',
        targetUserId: 'target-id',
        action: 'admin.test_action',
        entityType: 'user_profiles',
        entityId: 'entity-id',
        metadata: { key: 'value' },
      },
    });
  });

  it('should create audit log with null actor and target', async () => {
    prisma.auditLog.create.mockResolvedValue({
      id: 'audit-id',
      actor_user_id: null,
      target_user_id: null,
      action: 'admin.bootstrap_admin',
      entity_type: 'user_profiles',
      entity_id: null,
      metadata: { role: 'ADMIN' },
      created_at: new Date(),
    });

    await audit.log({
      actorUserId: null,
      targetUserId: null,
      action: 'admin.bootstrap_admin',
      entityType: 'user_profiles',
      entityId: null,
      metadata: { role: 'ADMIN' },
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorUserId: null,
        targetUserId: null,
        action: 'admin.bootstrap_admin',
        entityType: 'user_profiles',
        entityId: null,
        metadata: { role: 'ADMIN' },
      },
    });
  });

  it('should use transaction client when provided', async () => {
    const tx = {
      auditLog: {
        create: vi.fn().mockResolvedValue({
          id: 'audit-id',
          actor_user_id: null,
          target_user_id: 'target-id',
          action: 'admin.bootstrap_admin',
          entity_type: 'user_profiles',
          entity_id: 'target-id',
          metadata: { role: 'ADMIN' },
          created_at: new Date(),
        }),
      },
    } as unknown as PrismaService;

    await audit.log({
      actorUserId: null,
      targetUserId: 'target-id',
      action: 'admin.bootstrap_admin',
      entityType: 'user_profiles',
      entityId: 'target-id',
      metadata: { role: 'ADMIN' },
      tx,
    });

    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorUserId: null,
        targetUserId: 'target-id',
        action: 'admin.bootstrap_admin',
        entityType: 'user_profiles',
        entityId: 'target-id',
        metadata: { role: 'ADMIN' },
      },
    });
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('should default metadata to undefined when not provided', async () => {
    prisma.auditLog.create.mockResolvedValue({
      id: 'audit-id',
      actor_user_id: null,
      target_user_id: null,
      action: 'admin.test_action',
      entity_type: 'user_profiles',
      entity_id: null,
      metadata: null,
      created_at: new Date(),
    });

    await audit.log({
      actorUserId: null,
      targetUserId: null,
      action: 'admin.test_action',
      entityType: 'user_profiles',
      entityId: null,
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorUserId: null,
        targetUserId: null,
        action: 'admin.test_action',
        entityType: 'user_profiles',
        entityId: null,
        metadata: undefined,
      },
    });
  });
});
