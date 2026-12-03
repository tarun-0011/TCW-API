
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  InventoryListQueryDto,
  StockAdjustmentDto,
  StockDetailResponse,
  LowStockItem,
  InventoryAdjustmentEntry,
} from './dto/inventory.dto.js';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listInventory(query: InventoryListQueryDto, actorUserId: string) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (query.search) {
      where.OR = [
        { variant: { sku: { contains: query.search, mode: 'insensitive' } } },
        { variant: { name: { contains: query.search, mode: 'insensitive' } } },
        { variant: { product: { name: { contains: query.search, mode: 'insensitive' } } } },
      ];
    }

    // Note: low_stock_only requires a cross-field comparison (quantity <= low_stock_threshold)
    // which Prisma cannot express in a where clause. We fetch all matching rows and filter in code.
    const lowStockOnly = query.lowStockOnly === true;

    const [allItems, totalAll] = await this.prisma.$transaction([
      this.prisma.inventory.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        include: {
          variant: {
            include: {
              product: true,
            },
          },
        },
      }),
      this.prisma.inventory.count({ where }),
    ]);

    let filteredItems = allItems;
    if (lowStockOnly) {
      filteredItems = allItems.filter(
        (item) => item.quantity <= item.lowStockThreshold,
      );
    }

    const total = filteredItems.length;
    const paginatedItems = filteredItems.slice(skip, skip + limit);

    await this.audit.log({
      actorUserId,
      action: 'admin.list_inventory',
      entityType: 'inventory',
      metadata: { page, limit, total, search: query.search ?? null, lowStockOnly },
    });

    const data = paginatedItems.map((item) => ({
      variantId: item.variantId,
      productId: item.variant.productId,
      productName: item.variant.product.name,
      sku: item.variant.sku,
      variantName: item.variant.name,
      quantity: item.quantity,
      lowStockThreshold: item.lowStockThreshold,
      isLowStock: item.quantity <= item.lowStockThreshold,
      isOutOfStock: item.quantity <= 0,
    }));

    return { data, meta: { page, limit, total } };
  }

  async listProductInventory(query: InventoryListQueryDto, actorUserId: string) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { slug: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    // Fetch products with their first (default) variant and inventory
    const [products, _total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          variants: {
            take: 1,
            orderBy: { createdAt: 'asc' },
            include: {
              inventory: true,
            },
          },
          category: true,
          subcategory: true,
          media: {
            where: { variantId: null },
            orderBy: { displayOrder: 'asc' },
            take: 1,
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    const lowStockOnly = query.lowStockOnly === true;

    let productData = products.map((p) => {
      const defaultVariant = p.variants[0];
      const inventory = defaultVariant?.inventory;
      const quantity = inventory?.quantity ?? 0;
      const lowStockThreshold = inventory?.lowStockThreshold ?? 0;

        const primary = p.media.find((m) => m.isPrimary) ?? p.media[0];
        return {
          variantId: defaultVariant?.id ?? null,
          productId: p.id,
          productName: p.name,
          category: p.category?.name ?? p.category ?? null,
          sellingPrice: defaultVariant ? Number(defaultVariant.price) : Number(p.sellingPrice ?? 0),
          sku: defaultVariant?.sku ?? null,
          quantity,
          lowStockThreshold,
          isLowStock: quantity <= lowStockThreshold,
          isOutOfStock: quantity <= 0,
          primaryImageUrl: primary
            ? `${process.env.SUPABASE_URL ?? ''}/storage/v1/object/public/${process.env.SUPABASE_STORAGE_BUCKET ?? 'product-media'}/${primary.storagePath}`
            : null,
        };
    });

    if (lowStockOnly) {
      productData = productData.filter((item) => item.quantity <= item.lowStockThreshold);
    }

    const totalAfterFilter = productData.length;
    const paginated = productData.slice(skip, skip + limit);

    await this.audit.log({
      actorUserId,
      action: 'admin.list_product_inventory',
      entityType: 'inventory',
      metadata: { page, limit, total: totalAfterFilter, search: query.search ?? null, lowStockOnly },
    });

    return {
      data: paginated,
      meta: { page, limit, total: totalAfterFilter },
    };
  }

  async getStockDetails(variantId: string, actorUserId: string): Promise<StockDetailResponse> {
    const inventory = await this.prisma.inventory.findUnique({
      where: { variantId },
      include: {
        variant: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!inventory) {
      throw new NotFoundException('Inventory record not found for this variant');
    }

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.get_stock_details',
      entityType: 'inventory',
      entityId: inventory.id,
    });

    return {
      variantId: inventory.variantId,
      productId: inventory.variant.productId,
      productName: inventory.variant.product.name,
      sku: inventory.variant.sku,
      variantName: inventory.variant.name,
      quantity: inventory.quantity,
      lowStockThreshold: inventory.lowStockThreshold,
      isLowStock: inventory.quantity <= inventory.lowStockThreshold,
      isOutOfStock: inventory.quantity <= 0,
    };
  }

  async adjustStock(
    variantId: string,
    dto: StockAdjustmentDto,
    actorUserId: string,
  ) {
    // Verify variant exists
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });
    if (!variant) {
      throw new NotFoundException('Variant not found');
    }

    // Transactional stock adjustment with row-level locking
    const result = await this.prisma.$transaction(async (tx) => {
      // Lock the inventory row to prevent concurrent updates
      const lockedInventory = await tx.$queryRawUnsafe(
        `SELECT id, variant_id, quantity FROM public.inventory WHERE variant_id = $1 FOR UPDATE`,
        variantId,
      );

      const inventoryRow = (lockedInventory as any[])?.[0];
      if (!inventoryRow) {
        throw new NotFoundException('Inventory record not found for this variant');
      }

      const currentQuantity = Number(inventoryRow.quantity);
      const newQuantity = currentQuantity + dto.quantityChange;

      // Reject negative resulting stock
      if (newQuantity < 0) {
        throw new BadRequestException(
          `Insufficient stock: current quantity is ${currentQuantity}, requested change would result in ${newQuantity}`,
        );
      }

      // Update inventory
      await tx.inventory.update({
        where: { variantId },
        data: {
          quantity: newQuantity,
          updatedAt: new Date(),
        },
      });

      // Insert adjustment history
      const adjustment = await tx.inventoryAdjustment.create({
        data: {
          variantId,
          changedBy: actorUserId,
          quantityChange: dto.quantityChange,
          reason: dto.reason,
        },
      });

      return { previousQuantity: currentQuantity, newQuantity, adjustment };
    });

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.adjust_stock',
      entityType: 'inventory_adjustments',
      entityId: result.adjustment.id,
      metadata: {
        variantId,
        sku: variant.sku,
        previousQuantity: result.previousQuantity,
        quantityChange: dto.quantityChange,
        newQuantity: result.newQuantity,
        reason: dto.reason,
      },
    });

    return {
      variantId,
      sku: variant.sku,
      previousQuantity: result.previousQuantity,
      quantityChange: dto.quantityChange,
      newQuantity: result.newQuantity,
      reason: dto.reason,
      adjustmentId: result.adjustment.id,
    };
  }

  async getLowStock(actorUserId: string): Promise<LowStockItem[]> {
    const lowStockItems = await this.prisma.inventory.findMany({
      where: {
        quantity: { lte: 0 }, // We'll filter in code for cross-field comparison
      },
      include: {
        variant: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { quantity: 'asc' },
    });

    await this.audit.log({
      actorUserId,
      action: 'admin.get_low_stock',
      entityType: 'inventory',
      metadata: { count: lowStockItems.length },
    });

    // Filter for quantity <= low_stock_threshold (cross-field comparison)
    return lowStockItems
      .filter((item) => item.quantity <= item.lowStockThreshold)
      .map((item) => ({
        variantId: item.variantId,
        productId: item.variant.productId,
        productName: item.variant.product.name,
        sku: item.variant.sku,
        variantName: item.variant.name,
        quantity: item.quantity,
        lowStockThreshold: item.lowStockThreshold,
        daysOfStock: null, // Would require sales velocity data (excluded per project scope)
      }));
  }

  async getAdjustmentHistory(
    variantId: string,
    actorUserId: string,
    page = 1,
    limit = 20,
  ) {
    const skip = (page - 1) * limit;

    const [adjustments, total] = await this.prisma.$transaction([
      this.prisma.inventoryAdjustment.findMany({
        where: { variantId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.inventoryAdjustment.count({ where: { variantId } }),
    ]);

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.get_adjustment_history',
      entityType: 'inventory_adjustments',
      metadata: { page, limit, total },
    });

    return {
      data: adjustments.map((a) => ({
        id: a.id,
        quantityChange: a.quantityChange,
        reason: a.reason,
        changedBy: a.changedBy,
        createdAt: a.createdAt,
      })),
      meta: { page, limit, total },
    };
  }
}
