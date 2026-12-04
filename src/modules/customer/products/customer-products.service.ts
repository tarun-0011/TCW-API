
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';

const STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? 'product-media';

function buildImageUrl(supabaseUrl: string, storagePath: string): string {
  return `${supabaseUrl}/storage/v1/object/public/${STORAGE_BUCKET}/${storagePath}`;
}

@Injectable()
export class CustomerProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async listProducts(query: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    subcategoryId?: string;
    sort?: string;
    order?: string;
    inStock?: boolean;
  }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      status: 'ACTIVE',
    };

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { slug: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query.subcategoryId) {
      where.subcategoryId = query.subcategoryId;
    }

    const inStock = String(query.inStock) === 'true';
    if (inStock) {
      where.variants = {
        some: {
          isActive: true,
          inventory: { quantity: { gt: 0 } },
        },
      };
    }

    const orderBy: Record<string, string> = {};
    const sortField = query.sort ?? 'createdAt';
    const sortOrder = query.order ?? 'desc';
    orderBy[sortField] = sortOrder;

    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          variants: {
            where: { isActive: true },
            include: { inventory: true },
          },
          media: {
            where: { variantId: null },
            orderBy: { displayOrder: 'asc' },
          },
          category: { select: { id: true, name: true } },
          subcategory: { select: { id: true, name: true } },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    const supabaseUrl = process.env.SUPABASE_URL ?? '';

    const data = products.map((p) => {
      const activeVariants = p.variants ?? [];
      const totalStock = activeVariants.reduce(
        (sum, v) => sum + (v.inventory?.quantity ?? 0),
        0,
      );
      const primary =
        p.media.find((m) => m.isPrimary) ?? p.media[0] ?? null;

      return {
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        category: p.category?.name ?? null,
        subcategory: p.subcategory?.name ?? null,
        categoryId: p.categoryId,
        subcategoryId: p.subcategoryId,
        sellingPrice: p.sellingPrice != null ? Number(p.sellingPrice) : null,
        compareAtPrice: p.compareAtPrice != null ? Number(p.compareAtPrice) : null,
        attributes: p.attributes as Record<string, unknown>,
        totalStock,
        inStock: totalStock > 0,
        primaryImageUrl: primary
          ? buildImageUrl(supabaseUrl, primary.storagePath)
          : null,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      };
    });

    return { data, meta: { page, limit, total } };
  }

  async getProductDetail(slug: string) {
    const product = await this.prisma.product.findUnique({
      where: { slug },
      include: {
        variants: {
          where: { isActive: true },
          include: { inventory: true },
        },
        media: {
          where: { variantId: null },
          orderBy: { displayOrder: 'asc' },
        },
        category: { select: { id: true, name: true } },
        subcategory: { select: { id: true, name: true } },
      },
    });

    if (!product || product.status !== 'ACTIVE') {
      throw new NotFoundException('Product not found');
    }

    const activeVariants = product.variants ?? [];
    const totalStock = activeVariants.reduce(
      (sum, v) => sum + (v.inventory?.quantity ?? 0),
      0,
    );

    const supabaseUrl = process.env.SUPABASE_URL ?? '';
    const media = (product.media ?? []).map((m) => ({
      id: m.id,
      url: buildImageUrl(supabaseUrl, m.storagePath),
      displayOrder: m.displayOrder,
      isPrimary: m.isPrimary,
    }));

    const primary = media.find((m) => m.isPrimary) ?? media[0] ?? null;

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      category: product.category?.name ?? null,
      subcategory: product.subcategory?.name ?? null,
      categoryId: product.categoryId,
      subcategoryId: product.subcategoryId,
      sellingPrice: product.sellingPrice != null ? Number(product.sellingPrice) : null,
      compareAtPrice: product.compareAtPrice != null ? Number(product.compareAtPrice) : null,
      attributes: product.attributes as Record<string, unknown>,
      totalStock,
      inStock: totalStock > 0,
      primaryImage: primary
        ? { id: primary.id, url: primary.url }
        : null,
      gallery: media,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
  }
}
