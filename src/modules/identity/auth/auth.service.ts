
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { ProfilesService } from '../profiles/profiles.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profilesService: ProfilesService,
  ) {}

  async getOrCreateProfile(userId: string) {
    return this.profilesService.getOrCreateProfile(userId);
  }
}
