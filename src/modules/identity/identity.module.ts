
import { Module } from '@nestjs/common';

import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { ActiveAccountGuard } from './auth/active-account.guard.js';
import { RolesGuard } from './auth/roles.guard.js';
import { SupabaseJwtVerifier } from './auth/supabase-jwt.verifier.js';
import { ProfilesController } from './profiles/profiles.controller.js';
import { ProfilesService } from './profiles/profiles.service.js';

@Module({
  controllers: [AuthController, ProfilesController],
  providers: [
    AuthService,
    AuthGuard,
    ActiveAccountGuard,
    RolesGuard,
    SupabaseJwtVerifier,
    ProfilesService,
  ],
  exports: [
    AuthGuard,
    ActiveAccountGuard,
    RolesGuard,
    AuthService,
    SupabaseJwtVerifier,
    ProfilesService,
  ],
})
export class IdentityModule {}
