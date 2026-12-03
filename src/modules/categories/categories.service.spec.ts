
import { vi } from 'vitest';

import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CategoriesService } from './categories.service.js';

const prisma = {
  category: {
    findUnique: vi.fn(),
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

const service = new CategoriesService(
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

describe('CategoriesService', () => {
  it('should list categories with pagination', async () => {
    prisma.category.findMany.mockResolvedValue([
      { id: 'c1', name: 'Sarees', slug: 'sarees', description: null, isActive: true, sortOrder: 1, createdAt: new Date(), updatedAt: new Date() },
    ]);
    prisma.category.count.mockResolvedValue(1);

    const result = await service.listCategories({ page: 1, limit: 20 }, 'user-1');

    expect(result.data).toHaveLength(1);
    expect(result.data[0].name).toBe('Sarees');
    expect(result.meta.total).toBe(1);
    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      action: 'admin.list_categories',
      entityType: 'categories',
      metadata: { page: 1, limit: 20, total: 1, search: null },
    });
  });

  it('should create a category', async () => {
    prisma.category.findUnique.mockResolvedValue(null);
    prisma.category.create.mockResolvedValue({
      id: 'c1', name: 'Sarees', slug: 'sarees', description: null, isActive: true, sortOrder: 1, createdAt: new Date(), updatedAt: new Date(),
    });

    const result = await service.createCategory({
      name: 'Sarees',
      slug: 'sarees',
      description: 'Traditional sarees',
      isActive: true,
      sortOrder: 1,
    }, 'user-1');

    expect(result.name).toBe('Sarees');
    expect(result.slug).toBe('sarees');
    expect(prisma.category.create).toHaveBeenCalledWith({
      data: {
        name: 'Sarees',
        slug: 'sarees',
        description: 'Traditional sarees',
        isActive: true,
        sortOrder: 1,
      },
    });
    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      targetUserId: 'c1',
      action: 'admin.create_category',
      entityType: 'categories',
      entityId: 'c1',
      metadata: { name: 'Sarees', slug: 'sarees' },
    });
  });

  it('should reject duplicate slug on create', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 'c1', slug: 'sarees' });

    await expect(service.createCategory({
      name: 'Sarees',
      slug: 'sarees',
    }, 'user-1')).rejects.toThrow('Category with slug');
  });

  it('should update a category', async () => {
    prisma.category.findUnique.mockResolvedValue({
      id: 'c1', name: 'Sarees', slug: 'sarees', description: null, isActive: true, sortOrder: 1, createdAt: new Date(), updatedAt: new Date(),
    });
    prisma.category.update.mockResolvedValue({
      id: 'c1', name: 'Silk Sarees', slug: 'sarees', description: null, isActive: true, sortOrder: 1, createdAt: new Date(), updatedAt: new Date(),
    });

    const result = await service.updateCategory('c1', { name: 'Silk Sarees' }, 'user-1');

    expect(result.name).toBe('Silk Sarees');
    expect(prisma.category.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: { name: 'Silk Sarees', slug: 'sarees', description: null, isActive: true, sortOrder: 1 },
    });
  });

  it('should deactivate a category with no products', async () => {
    prisma.category.findUnique.mockResolvedValue({
      id: 'c1', name: 'Sarees', slug: 'sarees', description: null, isActive: true, sortOrder: 1, createdAt: new Date(), updatedAt: new Date(),
    });
    prisma.product.count.mockResolvedValue(0);
    prisma.category.update.mockResolvedValue({
      id: 'c1', name: 'Sarees', slug: 'sarees', description: null, isActive: false, sortOrder: 1, createdAt: new Date(), updatedAt: new Date(),
    });

    const result = await service.deactivateCategory('c1', 'user-1');

    expect(result.deactivated).toBe(true);
    expect(result.id).toBe('c1');
    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      targetUserId: 'c1',
      action: 'admin.deactivate_category',
      entityType: 'categories',
      entityId: 'c1',
    });
  });

  it('should reject deactivating a category with products', async () => {
    prisma.category.findUnique.mockResolvedValue({
      id: 'c1', name: 'Sarees', slug: 'sarees', description: null, isActive: true, sortOrder: 1, createdAt: new Date(), updatedAt: new Date(),
    });
    prisma.product.count.mockResolvedValue(3);

    await expect(service.deactivateCategory('c1', 'user-1')).rejects.toThrow('associated product');
  });

  it('should return 404 for non-existent category', async () => {
    prisma.category.findUnique.mockResolvedValue(null);

    await expect(service.getCategory('missing', 'user-1')).rejects.toThrow('Category not found');
  });
});
