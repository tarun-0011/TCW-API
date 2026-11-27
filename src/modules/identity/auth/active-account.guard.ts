
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

import type { AuthenticatedRequest } from './auth.guard.js';
import { PrismaService } from '../../../database/prisma.service.js';

@Injectable()
export class ActiveAccountGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    const profile = await this.prisma.userProfile.findUnique({
      where: {
        id: request.user.id,
      },
      select: {
        status: true,
      },
    });

    if (!profile) {
      throw new ForbiddenException('User profile not found');
    }

    if (profile.status !== 'ACTIVE') {
      throw new ForbiddenException('Your account is not active');
    }

    return true;
  }
}
