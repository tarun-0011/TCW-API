
import { vi } from 'vitest';

import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { InventoryService } from './inventory.service.js';

const prisma = {
  product: {
    findMany: vi.fn(),
    count: vi.fn(),
  },
  inventory: {
    findMany: vi.fn(),
    count: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    upsert: vi.fn(),
  },
  productVariant: {
    findUnique: vi.fn(),
    count: vi.fn(),
  },
  inventoryAdjustment: {
    create: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  $transaction: vi.fn(),
  $queryRawUnsafe: vi.fn(),
};

const audit = {
  log: vi.fn().mockResolvedValue(undefined),
};

const service = new InventoryService(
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

describe('InventoryService — product-level listing', () => {
  it('should list one row per product with default variant stock', async () => {
    prisma.product.findMany.mockResolvedValue([
      {
        id: 'prod-1', name: 'Banarasi Silk Saree', slug: 'banarasi-silk-saree',
        updatedAt: new Date(),
        variants: [{
          id: 'var-1', productId: 'prod-1', sku: 'TCW-SAR-abcd1234',
          inventory: { id: 'inv-1', variantId: 'var-1', quantity: 10, lowStockThreshold: 2 },
        }],
        category: { id: 'cat-1', name: 'Sarees' },
        subcategory: null,
        media: [],
      },
    ]);
    prisma.product.count.mockResolvedValue(1);

    const result = await service.listProductInventory({ page: 1, limit: 20 }, 'user-1');

    expect(result.data).toHaveLength(1);
    expect(result.data[0].productId).toBe('prod-1');
    expect(result.data[0].productName).toBe('Banarasi Silk Saree');
    expect(result.data[0].category).toBe('Sarees');
    expect(result.data[0].quantity).toBe(10);
    expect(result.data[0].isLowStock).toBe(false);
    expect(result.data[0].isOutOfStock).toBe(false);
    expect(result.data[0].variantId).toBe('var-1');
    expect(result.meta.total).toBe(1);
  });

  it('should filter low-stock products', async () => {
    prisma.product.findMany.mockResolvedValue([
      {
        id: 'prod-1', name: 'Low Stock Saree', slug: 'low-stock-saree',
        updatedAt: new Date(),
        variants: [{
          id: 'var-1', productId: 'prod-1', sku: 'TCW-SAR-xxxx',
          inventory: { id: 'inv-1', variantId: 'var-1', quantity: 1, lowStockThreshold: 5 },
        }],
        category: { id: 'cat-1', name: 'Sarees' },
        subcategory: null,
        media: [],
      },
      {
        id: 'prod-2', name: 'Ok Saree', slug: 'ok-saree',
        updatedAt: new Date(),
        variants: [{
          id: 'var-2', productId: 'prod-2', sku: 'TCW-SAR-yyyy',
          inventory: { id: 'inv-2', variantId: 'var-2', quantity: 50, lowStockThreshold: 5 },
        }],
        category: { id: 'cat-1', name: 'Sarees' },
        subcategory: null,
        media: [],
      },
    ]);
    prisma.product.count.mockResolvedValue(2);

    const result = await service.listProductInventory({ page: 1, limit: 20, lowStockOnly: true }, 'user-1');

    expect(result.data).toHaveLength(1);
    expect(result.data[0].productName).toBe('Low Stock Saree');
    expect(result.meta.total).toBe(1);
  });

  it('should adjust stock through the existing adjustment service', async () => {
    const variantId = 'var-1';
    const lockedRow = [{ id: 'inv-1', variant_id: variantId, quantity: 10 }];

    prisma.productVariant.findUnique.mockResolvedValue({
      id: variantId, productId: 'prod-1', sku: 'TCW-SAR-xxxx',
    });
    prisma.$queryRawUnsafe = vi.fn().mockResolvedValue(lockedRow);
    prisma.inventory.update.mockResolvedValue({
      id: 'inv-1', variantId, quantity: 20, lowStockThreshold: 2, updatedAt: new Date(),
    });
    prisma.inventoryAdjustment.create.mockResolvedValue({
      id: 'adj-1', variantId, changedBy: 'user-1', quantityChange: 10, reason: 'RECEIVED', createdAt: new Date(),
    });

    const result = await service.adjustStock(variantId, { quantityChange: 10, reason: 'RECEIVED' }, 'user-1');

    expect(result.previousQuantity).toBe(10);
    expect(result.newQuantity).toBe(20);
    expect(result.quantityChange).toBe(10);
    expect(result.reason).toBe('RECEIVED');
    expect(prisma.inventoryAdjustment.create).toHaveBeenCalledWith({
      data: {
        variantId,
        changedBy: 'user-1',
        quantityChange: 10,
        reason: 'RECEIVED',
      },
    });

    // Verify audit log with null targetUserId
    expect(audit.log).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      targetUserId: null,
      action: 'admin.adjust_stock',
      entityType: 'inventory_adjustments',
      entityId: expect.any(String),
      metadata: expect.objectContaining({
        variantId,
        quantityChange: 10,
        newQuantity: 20,
        reason: 'RECEIVED',
      }),
    });
  });

  it('should reject negative stock adjustment', async () => {
    prisma.productVariant.findUnique.mockResolvedValue({
      id: 'var-1', productId: 'prod-1', sku: 'TCW-SAR-xxxx',
    });
    prisma.$queryRawUnsafe = vi.fn().mockResolvedValue([{ id: 'inv-1', variant_id: 'var-1', quantity: 3 }]);

    await expect(service.adjustStock('var-1', { quantityChange: -10, reason: 'SOLD' }, 'user-1'))
      .rejects.toThrow('Insufficient stock');
  });
});
