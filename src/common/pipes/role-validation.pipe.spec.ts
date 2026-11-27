
import { BadRequestException } from '@nestjs/common';
import { RoleValidationPipe } from './role-validation.pipe.js';

describe('RoleValidationPipe', () => {
  const pipe = new RoleValidationPipe();

  it('should pass CUSTOMER', () => {
    expect(pipe.transform('CUSTOMER', { data: 'role' })).toBe('CUSTOMER');
  });

  it('should pass ADMIN', () => {
    expect(pipe.transform('ADMIN', { data: 'role' })).toBe('ADMIN');
  });

  it('should pass SUPPORT', () => {
    expect(pipe.transform('SUPPORT', { data: 'role' })).toBe('SUPPORT');
  });

  it('should reject an invalid role', () => {
    expect(() => pipe.transform('SUPER_ADMIN', { data: 'role' })).toThrow(
      BadRequestException,
    );
  });

  it('should reject an empty string', () => {
    expect(() => pipe.transform('', { data: 'role' })).toThrow(
      BadRequestException,
    );
  });

  it('should reject lowercase role names', () => {
    expect(() => pipe.transform('admin', { data: 'role' })).toThrow(
      BadRequestException,
    );
  });
});
