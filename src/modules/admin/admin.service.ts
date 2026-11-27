
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  ChangeStatusDto,
  AssignRoleDto,
  UserListQueryDto,
  ALLOWED_ROLES,
} from './dto/admin.dto.js';

export interface UserSummary {
  id: string;
  displayName: string | null;
  email: string | null;
  status: string;
  roles: string[];
  createdAt: Date;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listUsers(query: UserListQueryDto, actorUserId: string) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (query.search) {
      where.OR = [
        { displayName: { contains: query.search, mode: 'insensitive' } },
        { id: { contains: query.search } },
      ];
    }

    const [users, total] = await this.prisma.$transaction([
      this.prisma.userProfile.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          roles: {
            include: { role: true },
          },
        },
      }),
      this.prisma.userProfile.count({ where }),
    ]);

    await this.audit.log({
      actorUserId,
      action: 'admin.list_users',
      entityType: 'user_profiles',
      metadata: { page, limit, total, search: query.search ?? null },
    });

    return {
      data: users.map((u) => ({
        id: u.id,
        displayName: u.displayName,
        status: u.status,
        roles: u.roles.map((ur) => ur.role.name),
        createdAt: u.createdAt,
      })),
      meta: { page, limit, total },
    };
  }

  async getUserDetail(userId: string, actorUserId: string) {
    const profile = await this.prisma.userProfile.findUnique({
      where: { id: userId },
      include: {
        roles: {
          include: { role: true },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('User not found');
    }

    await this.audit.log({
      actorUserId,
      targetUserId: userId,
      action: 'admin.get_user_detail',
      entityType: 'user_profiles',
      entityId: userId,
    });

    return {
      id: profile.id,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      status: profile.status,
      roles: profile.roles.map((ur) => ur.role.name),
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    };
  }

  async changeStatus(
    userId: string,
    dto: ChangeStatusDto,
    actorUserId: string,
  ) {
    if (actorUserId === userId) {
      throw new ForbiddenException('You cannot change your own account status');
    }

    const profile = await this.prisma.userProfile.findUnique({
      where: { id: userId },
      include: {
        roles: {
          include: { role: true },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('User not found');
    }

    // Prevent deactivating/suspending the last administrator
    if (
      dto.status !== 'ACTIVE' &&
      profile.roles.some((ur) => ur.role.name === 'ADMIN')
    ) {
      const adminCount = await this.prisma.userRole.count({
        where: {
          role: { name: 'ADMIN' },
          user: { status: { in: ['ACTIVE', 'SUSPENDED'] } },
        },
      });

      if (adminCount <= 1) {
        throw new ForbiddenException(
          'Cannot modify the last administrator account',
        );
      }
    }

    const updated = await this.prisma.userProfile.update({
      where: { id: userId },
      data: { status: dto.status },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: userId,
      action: `admin.change_status_${dto.status.toLowerCase()}`,
      entityType: 'user_profiles',
      entityId: userId,
      metadata: { previousStatus: profile.status, newStatus: dto.status },
    });

    return {
      id: updated.id,
      status: updated.status,
    };
  }

  async getUserRoles(userId: string, actorUserId: string) {
    const profile = await this.prisma.userProfile.findUnique({
      where: { id: userId },
    });

    if (!profile) {
      throw new NotFoundException('User not found');
    }

    const userRoles = await this.prisma.userRole.findMany({
      where: { userId },
      include: { role: true },
      orderBy: { assignedAt: 'asc' },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: userId,
      action: 'admin.get_user_roles',
      entityType: 'user_profiles',
      entityId: userId,
    });

    return {
      userId,
      roles: userRoles.map((ur) => ur.role.name),
    };
  }

  async assignRole(
    userId: string,
    dto: AssignRoleDto,
    actorUserId: string,
  ) {
    if (actorUserId === userId) {
      throw new ForbiddenException('You cannot assign a role to yourself');
    }

    const role = await this.prisma.role.findUnique({
      where: { name: dto.role },
    });

    if (!role) {
      throw new BadRequestException('Invalid role name');
    }

    const profile = await this.prisma.userProfile.findUnique({
      where: { id: userId },
    });

    if (!profile) {
      throw new NotFoundException('User not found');
    }

    // Check if already has the role
    const existing = await this.prisma.userRole.findUnique({
      where: {
        userId_roleId: { userId, roleId: role.id },
      },
    });

    if (existing) {
      throw new BadRequestException('User already has this role');
    }

    await this.prisma.userRole.create({
      data: { userId, roleId: role.id },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: userId,
      action: 'admin.assign_role',
      entityType: 'user_profiles',
      entityId: userId,
      metadata: { role: dto.role },
    });

    return {
      userId,
      role: dto.role,
      assigned: true,
    };
  }

  async removeRole(userId: string, roleName: string, actorUserId: string) {
    if (actorUserId === userId && roleName === 'ADMIN') {
      throw new ForbiddenException('You cannot remove your own ADMIN role');
    }

    if (!ALLOWED_ROLES.includes(roleName as any)) {
      throw new BadRequestException('Invalid role name');
    }

    const role = await this.prisma.role.findUnique({
      where: { name: roleName },
    });

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    // Prevent removing the last administrator
    if (roleName === 'ADMIN') {
      const adminCount = await this.prisma.userRole.count({
        where: {
          role: { name: 'ADMIN' },
          user: { status: { in: ['ACTIVE', 'SUSPENDED'] } },
        },
      });

      // Check if this user is an admin
      const userHasAdmin = await this.prisma.userRole.findFirst({
        where: { userId, roleId: role.id },
      });

      if (userHasAdmin && adminCount <= 1) {
        throw new ForbiddenException(
          'Cannot remove the last administrator role',
        );
      }
    }

    const deleted = await this.prisma.userRole.delete({
      where: {
        userId_roleId: { userId, roleId: role.id },
      },
    });

    if (!deleted) {
      throw new NotFoundException('User does not have this role');
    }

    await this.audit.log({
      actorUserId,
      targetUserId: userId,
      action: 'admin.remove_role',
      entityType: 'user_profiles',
      entityId: userId,
      metadata: { role: roleName },
    });

    return {
      userId,
      role: roleName,
      removed: true,
    };
  }

  async bootstrapAdmin(
    targetUserId: string,
    actorUserId: string | null,
    bootstrapTargetUserId?: string,
  ) {
    // Restrict target when allowlist is configured
    if (bootstrapTargetUserId && targetUserId !== bootstrapTargetUserId) {
      throw new ForbiddenException('Target user is not authorized for bootstrap');
    }

    // Validate target user exists
    const profile = await this.prisma.userProfile.findUnique({
      where: { id: targetUserId },
    });

    if (!profile) {
      throw new NotFoundException('Target user profile not found');
    }

    return this.prisma.$transaction(async (tx) => {
      // Transaction-scoped advisory lock protecting the one-time admin bootstrap.
      // The lock key (837462) is a stable, application-specific constant that must
      // remain unchanged across instances; all servers must use the same value so
      // concurrent bootstrap requests serialize against a single lock.
      await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(837462::bigint)::text AS lock_result');

      // Global one-time check: reject if any ADMIN already exists
      const adminCount = await tx.userRole.count({
        where: {
          role: { name: 'ADMIN' },
        },
      });

      if (adminCount > 0) {
        throw new ForbiddenException('Bootstrap already completed');
      }

      const adminRole = await tx.role.findUnique({
        where: { name: 'ADMIN' },
      });

      if (!adminRole) {
        throw new BadRequestException('ADMIN role not found');
      }

      // Defensive: reject if target already has ADMIN
      const existingAdminRole = await tx.userRole.findFirst({
        where: {
          userId: targetUserId,
          roleId: adminRole.id,
        },
      });

      if (existingAdminRole) {
        throw new ForbiddenException('Bootstrap already completed');
      }

      await tx.userRole.create({
        data: { userId: targetUserId, roleId: adminRole.id },
      });

      await this.audit.log({
        actorUserId: null,
        targetUserId,
        action: 'admin.bootstrap_admin',
        entityType: 'user_profiles',
        entityId: targetUserId,
        metadata: { role: 'ADMIN' },
        tx: tx as unknown as PrismaService,
      });

      return {
        userId: targetUserId,
        role: 'ADMIN',
        alreadyAssigned: false,
      };
    });
  }
}
