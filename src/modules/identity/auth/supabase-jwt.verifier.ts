
import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';

import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  type JWTPayload,
} from 'jose';

export interface AuthenticatedUser {
  id: string;
  email?: string;
  phone?: string;
  supabaseRole?: string;
}

@Injectable()
export class SupabaseJwtVerifier {
  private readonly issuer: string;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(config: ConfigService) {
    const supabaseUrl = config.get<string>('SUPABASE_URL');

    if (!supabaseUrl) {
      throw new InternalServerErrorException(
        'SUPABASE_URL is not configured',
      );
    }

    const normalizedUrl = supabaseUrl.replace(/\/+$/, '');

    this.issuer = `${normalizedUrl}/auth/v1`;

    this.jwks = createRemoteJWKSet(
      new URL(`${this.issuer}/.well-known/jwks.json`),
    );
  }

  async verify(token: string): Promise<AuthenticatedUser> {
    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        issuer: this.issuer,
        audience: 'authenticated',
      });

      return this.mapUser(payload);
    } catch (error) {
      // Invalid user-supplied token claims or signature.
      if (error instanceof UnauthorizedException) {
        throw error;
      }

      // Supabase signing-key endpoint problems are infrastructure failures.
      if (
        error instanceof Error &&
        ['JWKSTimeout', 'JWKSInvalid'].includes(error.name)
      ) {
        throw new InternalServerErrorException(
          'Unable to retrieve Supabase signing keys',
        );
      }

      // JOSE validation errors indicate an invalid token.
      if (error instanceof errors.JOSEError) {
        throw new UnauthorizedException(
          'Invalid or expired access token',
        );
      }

      // Network errors and unexpected failures must not become 401 responses.
      throw new InternalServerErrorException(
        'Unable to verify access token',
      );
    }
  }

  private mapUser(payload: JWTPayload): AuthenticatedUser {
    if (!payload.sub || !this.isUuid(payload.sub)) {
      throw new UnauthorizedException('Invalid token subject');
    }

    return {
      id: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      phone: typeof payload.phone === 'string' ? payload.phone : undefined,
      supabaseRole:
        typeof payload.role === 'string' ? payload.role : undefined,
    };
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    );
  }
}
