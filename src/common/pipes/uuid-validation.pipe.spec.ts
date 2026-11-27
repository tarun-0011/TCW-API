
import { BadRequestException } from '@nestjs/common';
import { UuidValidationPipe } from './uuid-validation.pipe.js';

describe('UuidValidationPipe', () => {
  const pipe = new UuidValidationPipe();

  it('should pass a valid UUID', () => {
    const result = pipe.transform(
      'e42b7af6-5567-4311-9372-fda14f10ba0f',
      { data: 'id' },
    );
    expect(result).toBe('e42b7af6-5567-4311-9372-fda14f10ba0f');
  });

  it('should pass a valid UUID with uppercase hex', () => {
    const result = pipe.transform(
      'E42B7AF6-5567-4311-9372-FDA14F10BA0F',
      { data: 'id' },
    );
    expect(result).toBe('E42B7AF6-5567-4311-9372-FDA14F10BA0F');
  });

  it('should reject a non-UUID string', () => {
    expect(() =>
      pipe.transform('not-a-uuid', { data: 'id' }),
    ).toThrow(BadRequestException);
  });

  it('should reject a short string', () => {
    expect(() => pipe.transform('123', { data: 'id' })).toThrow(
      BadRequestException,
    );
  });

  it('should reject an empty string', () => {
    expect(() => pipe.transform('', { data: 'id' })).toThrow(
      BadRequestException,
    );
  });

  it('should reject a malformed UUID (wrong segment lengths)', () => {
    expect(() =>
      pipe.transform('e42b7af6-5567-4311-9372-fda14f10ba0', { data: 'id' }),
    ).toThrow(BadRequestException);
  });
});
