import { describe, it, expect } from 'vitest';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateSubcategoryDto, UpdateSubcategoryDto } from './subcategories.dto.js';

const validCategoryId = 'e42b7af6-5567-4311-9372-fda14f10ba0f';

describe('CreateSubcategoryDto validation', () => {
  const validateDto = async (data: Record<string, unknown>) => {
    const dto = plainToInstance(CreateSubcategoryDto, data);
    return validate(dto);
  };

  it('should accept valid categoryId, name, and slug', async () => {
    const errors = await validateDto({
      categoryId: validCategoryId,
      name: 'Kanjivaram',
      slug: 'kanjivaram',
    });
    expect(errors).toHaveLength(0);
  });

  it('should reject empty name', async () => {
    const errors = await validateDto({
      categoryId: validCategoryId,
      name: '',
      slug: 'kanjivaram',
    });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'name')).toBe(true);
  });

  it('should reject empty slug', async () => {
    const errors = await validateDto({
      categoryId: validCategoryId,
      name: 'Kanjivaram',
      slug: '',
    });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'slug')).toBe(true);
  });

  it('should accept whitespace-only name (not empty, same as prior behavior)', async () => {
    const errors = await validateDto({
      categoryId: validCategoryId,
      name: '   ',
      slug: 'kanjivaram',
    });
    expect(errors.some((e) => e.property === 'name')).toBe(false);
  });

  it('should accept whitespace-only slug (not empty, same as prior behavior)', async () => {
    const errors = await validateDto({
      categoryId: validCategoryId,
      name: 'Kanjivaram',
      slug: '   ',
    });
    expect(errors.some((e) => e.property === 'slug')).toBe(false);
  });

  it('should reject invalid categoryId (not UUID)', async () => {
    const errors = await validateDto({
      categoryId: 'not-a-uuid',
      name: 'Kanjivaram',
      slug: 'kanjivaram',
    });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'categoryId')).toBe(true);
  });
});

describe('UpdateSubcategoryDto validation', () => {
  const validateDto = async (data: Record<string, unknown>) => {
    const dto = plainToInstance(UpdateSubcategoryDto, data);
    return validate(dto);
  };

  it('should accept valid partial update', async () => {
    const errors = await validateDto({ name: 'Kanjivaram', slug: 'kanjivaram' });
    expect(errors).toHaveLength(0);
  });

  it('should accept empty object (no fields required)', async () => {
    const errors = await validateDto({});
    expect(errors).toHaveLength(0);
  });

  it('should reject empty name on update', async () => {
    const errors = await validateDto({ name: '', slug: 'kanjivaram' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'name')).toBe(true);
  });

  it('should reject empty slug on update', async () => {
    const errors = await validateDto({ name: 'Kanjivaram', slug: '' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'slug')).toBe(true);
  });
});
