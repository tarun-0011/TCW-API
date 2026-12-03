import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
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

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function generateInternalSku(): string {
  const hex = randomBytes(4).toString('hex'); // 8-character hex
  return `TCW-SAR-${hex}`;
}

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  status: ProductStatus;
  sellingPrice: number;
  compareAtPrice: number | null;
  attributes: Record<string, unknown>;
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
  categoryId: string | null;
  subcategoryId: string | null;
  status: ProductStatus;
  sellingPrice: number;
  compareAtPrice: number | null;
  attributes: Record<string, unknown>;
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

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query.subcategoryId) {
      where.subcategoryId = query.subcategoryId;
    }

    // Legacy free-text category filter (backward compatibility)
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
          category: true,
          subcategory: true,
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
      const defaultVariant = activeVariants[0] ?? p.variants[0];

      return {
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        category: p.category?.name ?? null,
        categoryId: p.categoryId,
        subcategoryId: p.subcategoryId,
        status: p.status as ProductStatus,
        sellingPrice: defaultVariant ? Number(defaultVariant.price) : Number(p.sellingPrice ?? 0),
        compareAtPrice: defaultVariant?.compareAtPrice != null
          ? Number(defaultVariant.compareAtPrice)
          : p.compareAtPrice != null
            ? Number(p.compareAtPrice)
            : null,
        attributes: p.attributes as Record<string, unknown>,
        variantCount: p.variants.length,
        activeVariantCount: activeVariants.length,
        totalStock,
        priceRange: totalStock > 0
          ? { min: Number(defaultVariant?.price ?? 0), max: Number(defaultVariant?.price ?? 0) }
          : null,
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
        category: true,
        subcategory: true,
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
      category: product.category?.name ?? null,
      categoryId: product.categoryId,
      subcategoryId: product.subcategoryId,
      status: product.status as ProductStatus,
      sellingPrice: Number(product.sellingPrice ?? 0),
      compareAtPrice: product.compareAtPrice ? Number(product.compareAtPrice) : null,
      attributes: product.attributes as Record<string, unknown>,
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

    // Validate category/subcategory combination
    if (dto.subcategoryId && !dto.categoryId) {
      throw new BadRequestException('Category ID is required when subcategory ID is provided');
    }

    if (dto.subcategoryId) {
      const subcategory = await this.prisma.subcategory.findUnique({
        where: { id: dto.subcategoryId },
      });
      if (!subcategory) {
        throw new BadRequestException('Subcategory not found');
      }
      if (subcategory.categoryId !== dto.categoryId) {
        throw new BadRequestException('Subcategory does not belong to the selected category');
      }
    }

    // Validate category exists if provided
    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });
      if (!category) {
        throw new BadRequestException('Category not found');
      }
    }

    // Generate internal SKU for the default variant
    let internalSku = generateInternalSku();
    let skuExists = await this.prisma.productVariant.findUnique({ where: { sku: internalSku } });
    while (skuExists) {
      internalSku = generateInternalSku();
      skuExists = await this.prisma.productVariant.findUnique({ where: { sku: internalSku } });
    }

    // Create product, default variant, and inventory transactionally
    const result = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: dto.name,
          slug,
          description: dto.description ?? null,
          categoryId: dto.categoryId ?? null,
          subcategoryId: dto.subcategoryId ?? null,
          sellingPrice: dto.sellingPrice,
          compareAtPrice: dto.compareAtPrice ?? null,
          attributes: (dto.attributes ?? {}) as any,
          status,
          createdBy: actorUserId,
        },
      });

      const variant = await tx.productVariant.create({
        data: {
          productId: product.id,
          sku: internalSku,
          name: dto.name,
          price: dto.sellingPrice,
          compareAtPrice: dto.compareAtPrice ?? null,
          attributes: (dto.attributes ?? {}) as any,
          isActive: true,
        },
        include: { inventory: true },
      });

      await tx.inventory.create({
        data: {
          variantId: variant.id,
          quantity: dto.quantity ?? 0,
          lowStockThreshold: dto.lowStockThreshold ?? 0,
        },
      });

      return { product, variant };
    });

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.create_product',
      entityType: 'products',
      entityId: result.product.id,
      metadata: {
        name: result.product.name,
        slug: result.product.slug,
        status: result.product.status,
        sellingPrice: result.product.sellingPrice,
        categoryId: result.product.categoryId,
        subcategoryId: result.product.subcategoryId,
        sku: result.variant.sku,
      },
    });

    return {
      id: result.product.id,
      name: result.product.name,
      slug: result.product.slug,
      status: result.product.status,
      sellingPrice: Number(result.product.sellingPrice),
      compareAtPrice: result.product.compareAtPrice ? Number(result.product.compareAtPrice) : null,
      categoryId: result.product.categoryId,
      subcategoryId: result.product.subcategoryId,
      variant: {
        id: result.variant.id,
        sku: result.variant.sku,
        name: result.variant.name,
      },
    };
  }

  async updateProduct(id: string, dto: UpdateProductDto, actorUserId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { variants: { include: { inventory: true } } },
    });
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

    // Validate category/subcategory combination
    const categoryId = dto.categoryId ?? product.categoryId;
    const subcategoryId = dto.subcategoryId ?? product.subcategoryId;

    if (subcategoryId && !categoryId) {
      throw new BadRequestException('Category ID is required when subcategory ID is provided');
    }

    if (subcategoryId) {
      const subcategory = await this.prisma.subcategory.findUnique({
        where: { id: subcategoryId },
      });
      if (!subcategory) {
        throw new BadRequestException('Subcategory not found');
      }
      if (subcategory.categoryId !== categoryId) {
        throw new BadRequestException('Subcategory does not belong to the selected category');
      }
    }

    // Validate category exists if provided
    if (dto.categoryId && dto.categoryId !== product.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });
      if (!category) {
        throw new BadRequestException('Category not found');
      }
    }

    // Validate status transition
    let status: ProductStatus = product.status as ProductStatus;
    if (dto.status !== undefined) {
      status = dto.status;
      if (!PRODUCT_STATUSES.includes(status)) {
        throw new BadRequestException(`Invalid status '${status}'`);
      }
    }

    // ACTIVE requires at least one active variant
    if (status === 'ACTIVE') {
      const activeVariantCount = product.variants.filter((v) => v.isActive).length;
      if (activeVariantCount === 0) {
        throw new BadRequestException(
          'Cannot set product to ACTIVE without at least one active variant',
        );
      }
    }

    const updateData: Record<string, unknown> = {
      name: dto.name ?? product.name,
      slug,
      description: dto.description ?? product.description,
      categoryId: categoryId ?? null,
      subcategoryId: subcategoryId ?? null,
      status,
    };

    if (dto.sellingPrice !== undefined) {
      updateData['sellingPrice'] = dto.sellingPrice;
    }
    if (dto.compareAtPrice !== undefined) {
      updateData['compareAtPrice'] = dto.compareAtPrice;
    }
    if (dto.attributes !== undefined) {
      updateData['attributes'] = dto.attributes;
    }

    const updated = await this.prisma.product.update({
      where: { id },
      data: updateData,
    });

    // Update default variant and inventory if price or stock changed
    const defaultVariant = product.variants[0];
    if (defaultVariant) {
      const variantUpdateData: Record<string, unknown> = {};
      if (dto.sellingPrice !== undefined) {
        variantUpdateData['price'] = dto.sellingPrice;
      }
      if (dto.compareAtPrice !== undefined) {
        variantUpdateData['compareAtPrice'] = dto.compareAtPrice;
      }
      if (dto.attributes !== undefined) {
        variantUpdateData['attributes'] = dto.attributes;
      }

      if (Object.keys(variantUpdateData).length > 0) {
        await this.prisma.productVariant.update({
          where: { id: defaultVariant.id },
          data: variantUpdateData,
        });
      }

      if (dto.quantity !== undefined || dto.lowStockThreshold !== undefined) {
        await this.prisma.inventory.upsert({
          where: { variantId: defaultVariant.id },
          update: {
            quantity: dto.quantity !== undefined ? dto.quantity : undefined,
            lowStockThreshold: dto.lowStockThreshold !== undefined ? dto.lowStockThreshold : undefined,
          },
          create: {
            variantId: defaultVariant.id,
            quantity: dto.quantity ?? 0,
            lowStockThreshold: dto.lowStockThreshold ?? 0,
          },
        });
      }
    }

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
        sellingPrice: dto.sellingPrice ?? undefined,
        categoryId: dto.categoryId ?? undefined,
        subcategoryId: dto.subcategoryId ?? undefined,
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
