
import { vi } from 'vitest';

import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { SubcategoriesService } from './subcategories.service.js';

const prisma = {
  category: {
    findUnique: vi.fn(),
  },
  subcategory: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  product: {
    count: vi.fn(),
  },
  $transaction: vi.fn(),
};

const audit = {
  log: vi.fn().mockResolvedValue(undefined),
};

const service = new SubcategoriesService(
  prisma as unknown as PrismaService,
  audit as unknown as AuditService,
);

beforeEach(() => {
  vi.clearAllMocks();
  prisma.$transaction.mockImplementation(async (arg: any) => {
    if (Array.isArray(arg)) {
      return Promise.all(arg.map((op: any) => op));
    }
    return arg(prisma);
  });
});

describe('SubcategoriesService', () => {
  it('should list subcategories filtered by category', async () => {
    prisma.subcategory.findMany.mockResolvedValue([
      { id: 's1', categoryId: 'c1', name: 'Kanjivaram', slug: 'kanjivaram', description: null, isActive: true, sortOrder: 1, createdAt: new Date(), updatedAt: new Date(), category: { id: 'c1', name: 'Sarees' } },
    ]);
    prisma.subcategory.count.mockResolvedValue(1);

    const result = await service.listSubcategories({ categoryId: 'c1', page: 1, limit: 20 }, 'user-1');

    expect(result.data).toHaveLength(1);
    expect(result.data[0].name).toBe('Kanjivaram');
    expect(result.meta.total).toBe(1);
  });

  it('should create a subcategory under a valid category', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 'c1', name: 'Sarees' });
    prisma.subcategory.findFirst.mockResolvedValue(null);
    prisma.subcategory.create.mockResolvedValue({
      id: 's1', categoryId: 'c1', name: 'Kanjivaram', slug: 'kanjivaram', description: null, isActive: true, sortOrder: 1, createdAt: new Date(), updatedAt: new Date(),
    });

    const result = await service.createSubcategory({
      categoryId: 'c1',
      name: 'Kanjivaram',
      slug: 'kanjivaram',
    }, 'user-1');

    expect(result.categoryId).toBe('c1');
    expect(result.name).toBe('Kanjivaram');
    expect(prisma.subcategory.create).toHaveBeenCalledWith({
      data: {
        categoryId: 'c1',
        name: 'Kanjivaram',
        slug: 'kanjivaram',
        description: null,
        isActive: true,
        sortOrder: 0,
      },
    });

    // Verify audit log with null targetUserId
    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      targetUserId: null,
      action: 'admin.create_subcategory',
      entityType: 'subcategories',
      entityId: 's1',
      metadata: expect.objectContaining({
        name: 'Kanjivaram',
        slug: 'kanjivaram',
        categoryId: 'c1',
      }),
    });
  });

  it('should reject subcategory under non-existent category', async () => {
    prisma.category.findUnique.mockResolvedValue(null);

    await expect(service.createSubcategory({
      categoryId: 'missing',
      name: 'Test',
      slug: 'test',
    }, 'user-1')).rejects.toThrow('Parent category not found');
  });

  it('should reject duplicate slug within same category', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 'c1', name: 'Sarees' });
    prisma.subcategory.findFirst.mockResolvedValue({
      id: 's1', categoryId: 'c1', name: 'Kanjivaram', slug: 'kanjivaram',
    });

    await expect(service.createSubcategory({
      categoryId: 'c1',
      name: 'Kanjivaram',
      slug: 'kanjivaram',
    }, 'user-1')).rejects.toThrow('already exists');
  });

  it('should validate subcategory belongs to category', async () => {
    prisma.subcategory.findUnique.mockResolvedValue({
      id: 's1', categoryId: 'c2', name: 'Test',
    });

    await expect(service.validateSubcategoryBelongsToCategory('c1', 's1')).rejects.toThrow(
      'does not belong to the selected category',
    );
  });

  it('should pass validation when subcategory belongs to category', async () => {
    prisma.subcategory.findUnique.mockResolvedValue({
      id: 's1', categoryId: 'c1', name: 'Test',
    });

    await expect(service.validateSubcategoryBelongsToCategory('c1', 's1')).resolves.toBeUndefined();
  });

  it('should pass validation when no subcategory provided', async () => {
    await expect(service.validateSubcategoryBelongsToCategory('c1', null)).resolves.toBeUndefined();
  });
});
