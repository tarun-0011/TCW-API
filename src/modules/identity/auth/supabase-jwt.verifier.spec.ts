
import { ConfigService } from '@nestjs/config';
import {
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  exportJWK,
  generateKeyPair,
  SignJWT,
  type JWTPayload,
} from 'jose';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { SupabaseJwtVerifier } from './supabase-jwt.verifier.js';

const SUPABASE_URL = 'https://test-project.supabase.co';
const ISSUER = `${SUPABASE_URL}/auth/v1`;
const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const KEY_ID = 'test-key';

describe('SupabaseJwtVerifier', () => {
  let privateKey: CryptoKey;
  let publicJwk: Awaited<ReturnType<typeof exportJWK>>;

  beforeAll(async () => {
    const keyPair = await generateKeyPair('RS256');

    privateKey = keyPair.privateKey;
    publicJwk = {
      ...(await exportJWK(keyPair.publicKey)),
      kid: KEY_ID,
      alg: 'RS256',
      use: 'sig',
      key_ops: ['verify'],
    };
  });

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ keys: [publicJwk] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function createVerifier(url: string | undefined = SUPABASE_URL) {
    const config = {
      get: vi.fn().mockReturnValue(url),
    } as unknown as ConfigService;

    return new SupabaseJwtVerifier(config);
  }

  async function createToken(
    options: {
      subject?: string | null;
      issuer?: string;
      audience?: string;
      expiration?: string;
      payload?: JWTPayload;
    } = {},
  ) {
    const {
      issuer = ISSUER,
      audience = 'authenticated',
      expiration = '5m',
      payload = {},
    } = options;

    let token = new SignJWT(payload)
      .setProtectedHeader({ alg: 'RS256', kid: KEY_ID })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(expiration);

    if (options.subject !== null) {
      token = token.setSubject(options.subject ?? USER_ID);
    }

    return token.sign(privateKey);
  }

  it('should reject construction when SUPABASE_URL is missing', () => {
    expect(() => createVerifier('')).toThrow(
      InternalServerErrorException,
    );
  });

  it('should verify a valid token and map user claims', async () => {
    const verifier = createVerifier();

    const token = await createToken({
      payload: {
        email: 'customer@example.com',
        phone: '+919876543210',
        role: 'authenticated',
      },
    });

    await expect(verifier.verify(token)).resolves.toEqual({
      id: USER_ID,
      email: 'customer@example.com',
      phone: '+919876543210',
      supabaseRole: 'authenticated',
    });
  });

  it('should reject a token with an invalid subject', async () => {
    const verifier = createVerifier();
    const token = await createToken({ subject: 'not-a-uuid' });

    await expect(verifier.verify(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject a token without a subject', async () => {
    const verifier = createVerifier();
    const token = await createToken({ subject: null });

    await expect(verifier.verify(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject an expired token', async () => {
    const verifier = createVerifier();
    const token = await createToken({ expiration: '-10s' });

    await expect(verifier.verify(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject a token with the wrong issuer', async () => {
    const verifier = createVerifier();
    const token = await createToken({
      issuer: 'https://wrong-project.supabase.co/auth/v1',
    });

    await expect(verifier.verify(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject a token with the wrong audience', async () => {
    const verifier = createVerifier();
    const token = await createToken({
      audience: 'wrong-audience',
    });

    await expect(verifier.verify(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject a token with an invalid signature', async () => {
    const verifier = createVerifier();
    const anotherKeyPair = await generateKeyPair('RS256');

    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: KEY_ID })
      .setIssuer(ISSUER)
      .setAudience('authenticated')
      .setSubject(USER_ID)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(anotherKeyPair.privateKey);

    await expect(verifier.verify(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should return 500 when the JWKS endpoint has an invalid response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ invalid: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const verifier = createVerifier();
    const token = await createToken();

    await expect(verifier.verify(token)).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  it('should return 500 when the JWKS endpoint has a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('fetch failed')),
    );

    const verifier = createVerifier();
    const token = await createToken();

    await expect(verifier.verify(token)).rejects.toThrow(
      InternalServerErrorException,
    );
  });
});
