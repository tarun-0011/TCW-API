import { describe, it, expect } from 'vitest';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateCategoryDto, UpdateCategoryDto } from './categories.dto.js';

describe('CreateCategoryDto validation', () => {
  const validateDto = async (data: Record<string, unknown>) => {
    const dto = plainToInstance(CreateCategoryDto, data);
    return validate(dto);
  };

  it('should accept valid name and slug', async () => {
    const errors = await validateDto({ name: 'silksaree', slug: 'silksaree' });
    expect(errors).toHaveLength(0);
  });

  it('should accept valid name and slug with isActive and sortOrder', async () => {
    const errors = await validateDto({
      name: 'Sarees',
      slug: 'sarees',
      isActive: true,
      sortOrder: 0,
    });
    expect(errors).toHaveLength(0);
  });

  it('should reject empty name', async () => {
    const errors = await validateDto({ name: '', slug: 'silksaree' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'name')).toBe(true);
  });

  it('should reject empty slug', async () => {
    const errors = await validateDto({ name: 'silksaree', slug: '' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'slug')).toBe(true);
  });

  it('should accept whitespace-only name (not empty, same as prior behavior)', async () => {
    const errors = await validateDto({ name: '   ', slug: 'silksaree' });
    expect(errors.some((e) => e.property === 'name')).toBe(false);
  });

  it('should accept whitespace-only slug (not empty, same as prior behavior)', async () => {
    const errors = await validateDto({ name: 'silksaree', slug: '   ' });
    expect(errors.some((e) => e.property === 'slug')).toBe(false);
  });

  it('should reject missing name', async () => {
    const errors = await validateDto({ slug: 'silksaree' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'name')).toBe(true);
  });

  it('should reject missing slug', async () => {
    const errors = await validateDto({ name: 'silksaree' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'slug')).toBe(true);
  });
});

describe('UpdateCategoryDto validation', () => {
  const validateDto = async (data: Record<string, unknown>) => {
    const dto = plainToInstance(UpdateCategoryDto, data);
    return validate(dto);
  };

  it('should accept valid partial update with name and slug', async () => {
    const errors = await validateDto({ name: 'Sarees', slug: 'sarees' });
    expect(errors).toHaveLength(0);
  });

  it('should accept empty object (no fields required)', async () => {
    const errors = await validateDto({});
    expect(errors).toHaveLength(0);
  });

  it('should reject empty name on update', async () => {
    const errors = await validateDto({ name: '', slug: 'sarees' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'name')).toBe(true);
  });

  it('should reject empty slug on update', async () => {
    const errors = await validateDto({ name: 'Sarees', slug: '' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'slug')).toBe(true);
  });

  it('should accept whitespace-only name on update (not empty, same as prior behavior)', async () => {
    const errors = await validateDto({ name: '   ', slug: 'sarees' });
    expect(errors.some((e) => e.property === 'name')).toBe(false);
  });
});
