
import { vi } from 'vitest';

import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { ProductsService } from './products.service.js';
import { ProductStatus } from './dto/products.dto.js';

const prisma = {
  product: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  category: {
    findUnique: vi.fn(),
  },
  subcategory: {
    findUnique: vi.fn(),
  },
  productVariant: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
  inventory: {
    create: vi.fn(),
    upsert: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
  $transaction: vi.fn(),
};

const audit = {
  log: vi.fn().mockResolvedValue(undefined),
};

const service = new ProductsService(
  prisma as unknown as PrismaService,
  audit as unknown as AuditService,
);

beforeEach(() => {
  vi.clearAllMocks();
  prisma.$transaction.mockImplementation(async (callback: any) => callback(prisma));
});

describe('ProductsService — saree creation', () => {
  const createDto = {
    name: 'Banarasi Silk Saree',
    slug: 'banarasi-silk-saree',
    description: 'A beautiful silk saree',
    categoryId: 'cat-1',
    subcategoryId: 'sub-1',
    sellingPrice: 12999,
    compareAtPrice: 15999,
    attributes: { fabric: 'Pure Silk', colour: 'Maroon' },
    quantity: 10,
    lowStockThreshold: 2,
    status: 'DRAFT' as ProductStatus,
  };

  it('should create a saree with one default variant and inventory record', async () => {
    prisma.product.findUnique.mockResolvedValue(null);
    prisma.category.findUnique.mockResolvedValue({ id: 'cat-1', name: 'Sarees' });
    prisma.subcategory.findUnique.mockResolvedValue({ id: 'sub-1', categoryId: 'cat-1', name: 'Kanjivaram' });
    prisma.productVariant.findUnique.mockResolvedValue(null); // SKU uniqueness check

    const createdProduct = {
      id: 'prod-1', name: 'Banarasi Silk Saree', slug: 'banarasi-silk-saree',
      description: 'A beautiful silk saree', categoryId: 'cat-1', subcategoryId: 'sub-1',
      sellingPrice: 12999, compareAtPrice: 15999, attributes: {}, status: 'DRAFT',
      createdBy: 'user-1', createdAt: new Date(), updatedAt: new Date(),
    };
    const createdVariant = {
      id: 'var-1', productId: 'prod-1', sku: 'TCW-SAR-abcd1234', name: 'Banarasi Silk Saree',
      price: 12999, compareAtPrice: 15999, attributes: {}, isActive: true,
      createdAt: new Date(), updatedAt: new Date(),
    };

    prisma.product.create.mockResolvedValue(createdProduct);
    prisma.productVariant.create.mockResolvedValue(createdVariant);
    prisma.inventory.create.mockResolvedValue({
      id: 'inv-1', variantId: 'var-1', quantity: 10, lowStockThreshold: 2, updatedAt: new Date(),
    });

    const result = await service.createProduct(createDto, 'user-1');

    expect(result.id).toBe('prod-1');
    expect(result.sellingPrice).toBe(12999);
    expect(result.categoryId).toBe('cat-1');
    expect(result.subcategoryId).toBe('sub-1');
    expect(result.variant.sku).toMatch(/^TCW-SAR-/);

    // Verify product created with saree fields
    expect(prisma.product.create).toHaveBeenCalledWith({
      data: {
        name: 'Banarasi Silk Saree',
        slug: 'banarasi-silk-saree',
        description: 'A beautiful silk saree',
        categoryId: 'cat-1',
        subcategoryId: 'sub-1',
        sellingPrice: 12999,
        compareAtPrice: 15999,
        attributes: { fabric: 'Pure Silk', colour: 'Maroon' },
        status: 'DRAFT',
        createdBy: 'user-1',
      },
    });

    // Verify default variant created with internal SKU
    expect(prisma.productVariant.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          productId: 'prod-1',
          sku: expect.stringMatching(/^TCW-SAR-/),
          name: 'Banarasi Silk Saree',
          price: 12999,
          isActive: true,
        }),
      }),
    );

    // Verify inventory created for default variant
    expect(prisma.inventory.create).toHaveBeenCalledWith({
      data: { variantId: 'var-1', quantity: 10, lowStockThreshold: 2 },
    });

    // Verify audit log
    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      targetUserId: null,
      action: 'admin.create_product',
      entityType: 'products',
      entityId: 'prod-1',
      metadata: expect.objectContaining({
        name: 'Banarasi Silk Saree',
        sellingPrice: 12999,
        categoryId: 'cat-1',
        subcategoryId: 'sub-1',
      }),
    });
  });

  it('should reject missing category when subcategory is provided', async () => {
    await expect(service.createProduct({
      ...createDto,
      categoryId: undefined,
    }, 'user-1')).rejects.toThrow('Category ID is required');
  });

  it('should reject subcategory that does not belong to category', async () => {
    prisma.product.findUnique.mockResolvedValue(null);
    prisma.category.findUnique.mockResolvedValue({ id: 'cat-1', name: 'Sarees' });
    prisma.subcategory.findUnique.mockResolvedValue({ id: 'sub-2', categoryId: 'cat-2', name: 'Other' });

    await expect(service.createProduct(createDto, 'user-1')).rejects.toThrow(
      'does not belong to the selected category',
    );
  });

  it('should reject non-positive selling price', async () => {
    // This is validated by DTO, but service should handle it gracefully
    await expect(service.createProduct({
      ...createDto,
      sellingPrice: 0,
    }, 'user-1')).rejects.toThrow();
  });

  it('should roll back product creation if inventory creation fails', async () => {
    prisma.product.findUnique.mockResolvedValue(null);
    prisma.category.findUnique.mockResolvedValue({ id: 'cat-1', name: 'Sarees' });
    prisma.subcategory.findUnique.mockResolvedValue({ id: 'sub-1', categoryId: 'cat-1', name: 'Kanjivaram' });
    prisma.productVariant.findUnique.mockResolvedValue(null);

    prisma.product.create.mockResolvedValue({
      id: 'prod-1', name: 'Banarasi Silk Saree', slug: 'banarasi-silk-saree',
      sellingPrice: 12999, categoryId: 'cat-1', subcategoryId: 'sub-1', status: 'DRAFT',
      createdBy: 'user-1', createdAt: new Date(), updatedAt: new Date(),
    });
    prisma.productVariant.create.mockResolvedValue({
      id: 'var-1', productId: 'prod-1', sku: 'TCW-SAR-abcd1234', price: 12999, isActive: true,
    });
    prisma.inventory.create.mockRejectedValue(new Error('DB error'));

    await expect(service.createProduct(createDto, 'user-1')).rejects.toThrow('DB error');
  });

  it('should update saree product attributes and pricing', async () => {
    const existingProduct = {
      id: 'prod-1', name: 'Banarasi Silk Saree', slug: 'banarasi-silk-saree',
      description: 'Old desc', categoryId: 'cat-1', subcategoryId: 'sub-1',
      sellingPrice: 12999, compareAtPrice: null, attributes: {}, status: 'DRAFT',
      createdBy: 'user-1', createdAt: new Date(), updatedAt: new Date(),
      variants: [{
        id: 'var-1', productId: 'prod-1', sku: 'TCW-SAR-abcd1234', name: 'Banarasi Silk Saree',
        price: 12999, compareAtPrice: null, attributes: {}, isActive: true,
        inventory: { id: 'inv-1', variantId: 'var-1', quantity: 10, lowStockThreshold: 2, updatedAt: new Date() },
      }],
    };

    prisma.product.findUnique.mockResolvedValue(existingProduct);
    prisma.product.update.mockResolvedValue({
      ...existingProduct,
      sellingPrice: 14999,
      attributes: { fabric: 'Silk', colour: 'Red' },
    });

    await service.updateProduct('prod-1', {
      sellingPrice: 14999,
      attributes: { fabric: 'Silk', colour: 'Red' },
    }, 'user-1');

    expect(prisma.product.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: expect.objectContaining({
        sellingPrice: 14999,
        attributes: { fabric: 'Silk', colour: 'Red' },
      }),
    });

    // Verify default variant price updated
    expect(prisma.productVariant.update).toHaveBeenCalledWith({
      where: { id: 'var-1' },
      data: expect.objectContaining({ price: 14999 }),
    });

    // Verify audit log with null targetUserId
    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      targetUserId: null,
      action: 'admin.update_product',
      entityType: 'products',
      entityId: 'prod-1',
      metadata: expect.objectContaining({
        sellingPrice: 14999,
      }),
    });
  });

  it('should update product status with null targetUserId', async () => {
    const existingProduct = {
      id: 'prod-1', name: 'Banarasi Silk Saree', slug: 'banarasi-silk-saree',
      description: 'Old desc', categoryId: 'cat-1', subcategoryId: 'sub-1',
      sellingPrice: 12999, compareAtPrice: null, attributes: {}, status: 'DRAFT',
      createdBy: 'user-1', createdAt: new Date(), updatedAt: new Date(),
      variants: [{
        id: 'var-1', productId: 'prod-1', sku: 'TCW-SAR-abcd1234', name: 'Banarasi Silk Saree',
        price: 12999, compareAtPrice: null, attributes: {}, isActive: true,
        inventory: { id: 'inv-1', variantId: 'var-1', quantity: 10, lowStockThreshold: 2, updatedAt: new Date() },
      }],
    };

    prisma.product.findUnique.mockResolvedValue(existingProduct);
    prisma.product.update.mockResolvedValue({
      ...existingProduct,
      status: 'ACTIVE',
    });

    await service.changeProductStatus('prod-1', { status: 'ACTIVE' }, 'user-1');

    expect(prisma.product.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: { status: 'ACTIVE' },
    });

    // Verify audit log with null targetUserId
    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      targetUserId: null,
      action: 'admin.change_product_status_active',
      entityType: 'products',
      entityId: 'prod-1',
      metadata: { previousStatus: 'DRAFT', newStatus: 'ACTIVE' },
    });
  });
});
