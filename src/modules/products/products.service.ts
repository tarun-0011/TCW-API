
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CreateProductDto,
  UpdateProductDto,
  ChangeProductStatusDto,
  ProductListQueryDto,
  CreateVariantDto,
  UpdateVariantDto,
  ProductStatus,
  PRODUCT_STATUSES,
} from './dto/products.dto.js';

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string | null;
  status: ProductStatus;
  variantCount: number;
  activeVariantCount: number;
  totalStock: number;
  priceRange: { min: number | null; max: number | null } | null;
  primaryImageUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string | null;
  status: ProductStatus;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  variants: Array<{
    id: string;
    sku: string;
    name: string;
    price: number;
    compareAtPrice: number | null;
    attributes: Record<string, unknown>;
    isActive: boolean;
    quantity: number | null;
    lowStockThreshold: number | null;
    mediaCount: number;
  }>;
  media: Array<{
    id: string;
    storagePath: string;
    mediaType: string;
    displayOrder: number;
    isPrimary: boolean;
    variantId: string | null;
  }>;
}

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listProducts(query: ProductListQueryDto, actorUserId: string) {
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

    if (query.status) {
      where.status = query.status;
    }

    if (query.category) {
      where.category = query.category;
    }

    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          variants: {
            include: {
              inventory: true,
              media: {
                where: { variantId: null },
                orderBy: { displayOrder: 'asc' },
              },
            },
          },
          media: {
            where: { variantId: null },
            orderBy: { displayOrder: 'asc' },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    await this.audit.log({
      actorUserId,
      action: 'admin.list_products',
      entityType: 'products',
      metadata: { page, limit, total, search: query.search ?? null, status: query.status ?? null },
    });

    const data = products.map((p) => {
      const activeVariants = p.variants.filter((v) => v.isActive);
      const totalStock = activeVariants.reduce((sum, v) => sum + (v.inventory?.quantity ?? 0), 0);
      const prices = activeVariants
        .map((v) => Number(v.price))
        .filter((p) => p != null);
      const priceRange = prices.length > 0
        ? { min: Math.min(...prices), max: Math.max(...prices) }
        : null;

      return {
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        category: p.category,
        status: p.status as ProductStatus,
        variantCount: p.variants.length,
        activeVariantCount: activeVariants.length,
        totalStock,
        priceRange,
        primaryImageUrl: p.media.length > 0
          ? `${process.env.SUPABASE_URL ?? ''}/storage/v1/object/public/${process.env.SUPABASE_STORAGE_BUCKET ?? 'product-media'}/${p.media[0].storagePath}`
          : null,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      };
    });

    return { data, meta: { page, limit, total } };
  }

  async getProductDetail(id: string, actorUserId: string): Promise<ProductDetail> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        variants: {
          include: {
            inventory: true,
            media: {
              orderBy: { displayOrder: 'asc' },
            },
          },
        },
        media: {
          where: { variantId: null },
          orderBy: { displayOrder: 'asc' },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    await this.audit.log({
      actorUserId,
      targetUserId: id,
      action: 'admin.get_product_detail',
      entityType: 'products',
      entityId: id,
    });

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      category: product.category,
      status: product.status as ProductStatus,
      createdBy: product.createdBy,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
      variants: product.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        name: v.name,
        price: Number(v.price),
        compareAtPrice: v.compareAtPrice ? Number(v.compareAtPrice) : null,
        attributes: v.attributes as Record<string, unknown>,
        isActive: v.isActive,
        quantity: v.inventory?.quantity ?? null,
        lowStockThreshold: v.inventory?.lowStockThreshold ?? null,
        mediaCount: v.media.length,
      })),
      media: product.media.map((m) => ({
        id: m.id,
        storagePath: m.storagePath,
        mediaType: m.mediaType,
        displayOrder: m.displayOrder,
        isPrimary: m.isPrimary,
        variantId: m.variantId,
      })),
    };
  }

  async createProduct(dto: CreateProductDto, actorUserId: string) {
    // Generate slug from name if not provided
    let slug = dto.slug ?? generateSlug(dto.name);
    if (!slug) {
      slug = generateSlug(dto.name);
    }

    // Check slug uniqueness
    const existing = await this.prisma.product.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException(`A product with slug '${slug}' already exists`);
    }

    // Determine product status
    const status: ProductStatus = dto.status ?? 'DRAFT';

    // If ACTIVE, require an initial variant
    if (status === 'ACTIVE' && !dto.initialVariant) {
      throw new BadRequestException('An ACTIVE product requires at least one initial variant');
    }

    // Validate initial variant SKU uniqueness if provided
    if (dto.initialVariant) {
      const existingSku = await this.prisma.productVariant.findUnique({
        where: { sku: dto.initialVariant.sku },
      });
      if (existingSku) {
        throw new ConflictException(`Variant SKU '${dto.initialVariant.sku}' already exists`);
      }
    }

    // Create product, variant, and inventory transactionally
    const result = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: dto.name,
          slug,
          description: dto.description ?? null,
          category: dto.category ?? null,
          status,
          createdBy: actorUserId,
        },
      });

      let variant = null;
      if (dto.initialVariant) {
        variant = await tx.productVariant.create({
          data: {
            productId: product.id,
            sku: dto.initialVariant.sku,
            name: dto.initialVariant.name,
            price: dto.initialVariant.price,
            compareAtPrice: dto.initialVariant.compareAtPrice ?? null,
            attributes: (dto.initialVariant.attributes ?? {}) as any,
            isActive: true,
          },
          include: { inventory: true },
        });

        await tx.inventory.create({
          data: {
            variantId: variant.id,
            quantity: dto.initialVariant.quantity ?? 0,
            lowStockThreshold: dto.initialVariant.lowStockThreshold ?? 0,
          },
        });
      }

      return { product, variant };
    });

    await this.audit.log({
      actorUserId,
      targetUserId: result.product.id,
      action: 'admin.create_product',
      entityType: 'products',
      entityId: result.product.id,
      metadata: {
        name: result.product.name,
        slug: result.product.slug,
        status: result.product.status,
        hasInitialVariant: !!result.variant,
        sku: result.variant?.sku ?? null,
      },
    });

    return {
      id: result.product.id,
      name: result.product.name,
      slug: result.product.slug,
      status: result.product.status,
      variant: result.variant
        ? {
            id: result.variant.id,
            sku: result.variant.sku,
            name: result.variant.name,
          }
        : null,
    };
  }

  async updateProduct(id: string, dto: UpdateProductDto, actorUserId: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Handle slug change - check uniqueness
    let slug = product.slug;
    if (dto.slug !== undefined && dto.slug !== product.slug) {
      slug = dto.slug;
      const existing = await this.prisma.product.findUnique({ where: { slug } });
      if (existing) {
        throw new ConflictException(`A product with slug '${slug}' already exists`);
      }
    }

    // Validate status transition
    let status: ProductStatus = product.status as ProductStatus;
    if (dto.status !== undefined) {
      status = dto.status;
      if (!PRODUCT_STATUSES.includes(status)) {
        throw new BadRequestException(`Invalid status '${status}'`);
      }

      // ACTIVE requires at least one active variant
      if (status === 'ACTIVE') {
        const activeVariantCount = await this.prisma.productVariant.count({
          where: { productId: id, isActive: true },
        });
        if (activeVariantCount === 0) {
          throw new BadRequestException(
            'Cannot set product to ACTIVE without at least one active variant',
          );
        }
      }
    }

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name ?? product.name,
        slug,
        description: dto.description ?? product.description,
        category: dto.category ?? product.category,
        status,
      },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: id,
      action: 'admin.update_product',
      entityType: 'products',
      entityId: id,
      metadata: {
        name: dto.name ?? undefined,
        slug: slug !== product.slug ? slug : undefined,
        status: status !== product.status ? status : undefined,
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      status: updated.status,
    };
  }

  async changeProductStatus(id: string, dto: ChangeProductStatusDto, actorUserId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { variants: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const newStatus: ProductStatus = dto.status;

    // Validate transition
    if (newStatus === 'ACTIVE') {
      const activeVariantCount = product.variants.filter((v) => v.isActive).length;
      if (activeVariantCount === 0) {
        throw new BadRequestException(
          'Cannot publish product without at least one active variant',
        );
      }
    }

    const updated = await this.prisma.product.update({
      where: { id },
      data: { status: newStatus },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: id,
      action: `admin.change_product_status_${newStatus.toLowerCase()}`,
      entityType: 'products',
      entityId: id,
      metadata: { previousStatus: product.status, newStatus },
    });

    return {
      id: updated.id,
      status: updated.status,
      previousStatus: product.status,
    };
  }

  async addVariant(productId: string, dto: CreateVariantDto, actorUserId: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Check SKU uniqueness
    const existingSku = await this.prisma.productVariant.findUnique({
      where: { sku: dto.variant.sku },
    });
    if (existingSku) {
      throw new ConflictException(`Variant SKU '${dto.variant.sku}' already exists`);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.create({
        data: {
          productId,
          sku: dto.variant.sku,
          name: dto.variant.name,
          price: dto.variant.price,
          compareAtPrice: dto.variant.compareAtPrice ?? null,
          attributes: (dto.variant.attributes ?? {}) as any,
          isActive: true,
        },
      });

      await tx.inventory.create({
        data: {
          variantId: variant.id,
          quantity: dto.variant.quantity ?? 0,
          lowStockThreshold: dto.variant.lowStockThreshold ?? 0,
        },
      });

      return variant;
    });

    await this.audit.log({
      actorUserId,
      targetUserId: productId,
      action: 'admin.create_variant',
      entityType: 'product_variants',
      entityId: result.id,
      metadata: { productId, sku: result.sku, name: result.name },
    });

    return {
      id: result.id,
      productId,
      sku: result.sku,
      name: result.name,
      price: Number(result.price),
      isActive: result.isActive,
    };
  }

  async updateVariant(
    productId: string,
    variantId: string,
    dto: UpdateVariantDto,
    actorUserId: string,
  ) {
    // Verify variant belongs to the specified product
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
    });
    if (!variant) {
      throw new NotFoundException('Variant not found');
    }

    if (variant.productId !== productId) {
      throw new ForbiddenException('Variant does not belong to the specified product');
    }

    // Check SKU uniqueness if changing
    if (dto.variant.sku !== undefined && dto.variant.sku !== variant.sku) {
      const existingSku = await this.prisma.productVariant.findUnique({
        where: { sku: dto.variant.sku },
      });
      if (existingSku) {
        throw new ConflictException(`Variant SKU '${dto.variant.sku}' already exists`);
      }
    }

    const updated = await this.prisma.productVariant.update({
      where: { id: variantId },
      data: {
        name: dto.variant.name ?? variant.name,
        sku: dto.variant.sku ?? variant.sku,
        price: dto.variant.price ?? variant.price,
        compareAtPrice: dto.variant.compareAtPrice ?? variant.compareAtPrice,
        attributes: (dto.variant.attributes ?? variant.attributes) as any,
        isActive: dto.variant.isActive ?? variant.isActive,
      },
    });

    // Update inventory quantity/threshold if provided
    if (
      dto.variant.quantity !== undefined ||
      dto.variant.lowStockThreshold !== undefined
    ) {
      await this.prisma.inventory.upsert({
        where: { variantId },
        update: {
          quantity: dto.variant.quantity ?? undefined,
          lowStockThreshold: dto.variant.lowStockThreshold ?? undefined,
        },
        create: {
          variantId,
          quantity: dto.variant.quantity ?? 0,
          lowStockThreshold: dto.variant.lowStockThreshold ?? 0,
        },
      });
    }

    await this.audit.log({
      actorUserId,
      targetUserId: variantId,
      action: 'admin.update_variant',
      entityType: 'product_variants',
      entityId: variantId,
      metadata: { productId, sku: updated.sku },
    });

    return {
      id: updated.id,
      productId: updated.productId,
      sku: updated.sku,
      name: updated.name,
      price: Number(updated.price),
      isActive: updated.isActive,
    };
  }

  async deactivateVariant(productId: string, variantId: string, actorUserId: string) {
    // Verify variant belongs to the specified product
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });
    if (!variant) {
      throw new NotFoundException('Variant not found');
    }

    if (variant.productId !== productId) {
      throw new ForbiddenException('Variant does not belong to the specified product');
    }

    // Prevent deactivating the last active variant of an ACTIVE product
    if (variant.isActive && variant.product.status === 'ACTIVE') {
      const activeCount = await this.prisma.productVariant.count({
        where: { productId, isActive: true },
      });
      if (activeCount <= 1) {
        throw new BadRequestException(
          'Cannot deactivate the last active variant of an ACTIVE product',
        );
      }
    }

    const updated = await this.prisma.productVariant.update({
      where: { id: variantId },
      data: { isActive: false },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: variantId,
      action: 'admin.deactivate_variant',
      entityType: 'product_variants',
      entityId: variantId,
      metadata: { productId, sku: updated.sku },
    });

    return {
      id: updated.id,
      productId: updated.productId,
      sku: updated.sku,
      isActive: updated.isActive,
      deactivated: true,
    };
  }
}
