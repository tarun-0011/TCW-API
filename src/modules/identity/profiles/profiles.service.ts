
import type { PrismaClient } from '../../../generated/prisma/client.js';
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { randomBytes } from 'node:crypto';
import { isReservedUsername } from './dto/update-profile.dto.js';

export interface UserProfile {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  customerCode: string | null;
  profileCompleted: boolean;
  status: string;
  roles: string[];
  createdAt: Date;
}

type RawProfile = {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  customerCode: string | null;
  status: string;
  createdAt: Date;
  roles: { role: { name: string } }[];
};

const CUSTOMER_CODE_PREFIX = 'TCW-';
const CUSTOMER_CODE_LENGTH = 6;
const CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const MAX_CODE_RESERVE_ATTEMPTS = 10;

type TxClient = Omit<
  PrismaClient,
  '$on' | '$connect' | '$disconnect' | '$use' | '$extends'
>;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

function generateCustomerCode(): string {
  const bytes = randomBytes(CUSTOMER_CODE_LENGTH);
  let code = CUSTOMER_CODE_PREFIX;
  for (let i = 0; i < CUSTOMER_CODE_LENGTH; i++) {
    code += CHARSET[bytes[i] % CHARSET.length];
  }
  return code;
}

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) {}

  async getOrCreateProfile(userId: string): Promise<UserProfile> {
    let profile: RawProfile | null | undefined = undefined;

    try {
      profile = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.userProfile.findUnique({
          where: { id: userId },
          include: {
            roles: {
              include: {
                role: true,
              },
            },
          },
        });

        if (existing) {
          // Idempotent: assign a customer code only if one is missing.
          let customerCode = existing.customerCode;
          if (!customerCode) {
            customerCode = await this.assignCustomerCodeToExisting(tx, existing.id);
          }

          return { ...existing, customerCode };
        }

        // Create path: generate a unique customer code, retrying on collision.
        // A P2002 on `customer_code` means a code collision (regenerate + retry);
        // a P2002 on `id` means concurrent profile creation (re-read the profile).
        let customerCode: string | null = null;
        let created: RawProfile | null = null;
        let lastError: unknown = null;
        let attempts = 0;

        while (attempts < MAX_CODE_RESERVE_ATTEMPTS && !created) {
          attempts += 1;
          customerCode = generateCustomerCode();
          try {
            created = await tx.userProfile.create({
              data: {
                id: userId,
                customerCode,
                roles: {
                  create: {
                    role: {
                      connect: {
                        name: 'CUSTOMER',
                      },
                    },
                  },
                },
              },
              include: {
                roles: {
                  include: {
                    role: true,
                  },
                },
              },
            });
          } catch (error) {
            lastError = error;
            if (!isUniqueViolation(error)) {
              throw error;
            }
            const target = (error as { meta?: { target?: string[] } }).meta
              ?.target ?? [];
            const isCodeConflict = Array.isArray(target) && target.includes(
              'customer_code',
            );
            if (isCodeConflict) {
              // Regenerate the customer code and retry the create.
              continue;
            }
            // `id` conflict or other unique violation: concurrent creation.
            break;
          }
        }

        if (!created) {
          const lastMetaTarget =
            (lastError as { meta?: { target?: string[] } }).meta?.target ?? [];
          const isLastCodeConflict =
            Array.isArray(lastMetaTarget) &&
            lastMetaTarget.includes('customer_code');

          if (lastError && isUniqueViolation(lastError) && isLastCodeConflict) {
            throw new InternalServerErrorException(
              'Unable to generate a unique customer code',
            );
          }
          throw lastError ?? new InternalServerErrorException(
            'Unable to provision user profile',
          );
        }

        return { ...created };
      });
    } catch (error) {
      // Concurrent creation raced; fall through to re-read the profile.
      if (!isUniqueViolation(error)) {
        throw error;
      }

      profile = await this.prisma.userProfile.findUnique({
        where: { id: userId },
        include: {
          roles: {
            include: {
              role: true,
            },
          },
        },
      });
    }

    if (!profile) {
      throw new InternalServerErrorException(
        'Unable to provision user profile',
      );
    }

    return this.mapProfile(profile);
  }

  /**
   * Assigns a unique customer code to an existing profile that lacks one,
   * retrying on collision.
   */
  private async assignCustomerCodeToExisting(
    tx: TxClient,
    userId: string,
  ): Promise<string> {
    let attempts = 0;
    while (attempts < MAX_CODE_RESERVE_ATTEMPTS) {
      attempts += 1;
      const code = generateCustomerCode();
      try {
        const updated = await tx.userProfile.update({
          where: { id: userId },
          data: { customerCode: code },
          select: { id: true },
        });
        if (updated) {
          return code;
        }
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
        // Code taken; generate a new one and retry.
        continue;
      }
    }
    throw new InternalServerErrorException(
      'Unable to generate a unique customer code',
    );
  }

  async getProfile(userId: string): Promise<UserProfile> {
    const profile = await this.prisma.userProfile.findUnique({
      where: { id: userId },
      include: {
        roles: {
          include: {
            role: true,
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    return this.mapProfile(profile);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<UserProfile> {
    if (dto.username !== undefined) {
      dto.username = dto.username.toLowerCase().trim();
    }

    if (dto.username !== undefined && isReservedUsername(dto.username)) {
      throw new ConflictException(
        'This username is reserved and cannot be used.',
      );
    }

    const profile = await this.prisma.userProfile.findUnique({
      where: { id: userId },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    if (profile.status !== 'ACTIVE') {
      throw new ForbiddenException('Your account is not active');
    }

    // Preliminary uniqueness check (case-insensitive) for fast feedback.
    if (
      dto.username !== undefined &&
      dto.username !== profile.username
    ) {
      const existing = await this.prisma.userProfile.findFirst({
        where: {
          id: { not: userId },
          username: { equals: dto.username, mode: 'insensitive' },
        },
        select: { id: true },
      });

      if (existing) {
        throw new ConflictException('Username is already taken.');
      }
    }

    const data: Record<string, unknown> = {};
    if (dto.displayName !== undefined) {
      data.displayName = dto.displayName;
    }
    if (dto.username !== undefined) {
      data.username = dto.username;
    }
    if (dto.avatarUrl !== undefined) {
      data.avatarUrl = dto.avatarUrl;
    }

    const updated = await this.prisma.userProfile.update({
      where: { id: userId },
      data,
      include: {
        roles: {
          include: {
            role: true,
          },
        },
      },
    });

    return this.mapProfile(updated);
  }

  private mapProfile(profile: RawProfile): UserProfile {
    return {
      id: profile.id,
      username: profile.username,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      customerCode: profile.customerCode,
      profileCompleted:
        profile.username != null && profile.customerCode != null,
      status: profile.status,
      roles: profile.roles.map((ur) => ur.role.name),
      createdAt: profile.createdAt,
    };
  }
}
