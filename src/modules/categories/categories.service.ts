import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CategoryDto,
  CreateCategoryDto,
  UpdateCategoryDto,
  CategoryListQueryDto,
} from './dto/categories.dto.js';

function mapCategory(dto: {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}): CategoryDto {
  return {
    id: dto.id,
    name: dto.name,
    slug: dto.slug,
    description: dto.description,
    isActive: dto.isActive,
    sortOrder: dto.sortOrder,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listCategories(query: CategoryListQueryDto, actorUserId: string) {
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

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const [categories, total] = await this.prisma.$transaction([
      this.prisma.category.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.category.count({ where }),
    ]);

    await this.audit.log({
      actorUserId,
      action: 'admin.list_categories',
      entityType: 'categories',
      metadata: { page, limit, total, search: query.search ?? null },
    });

    return {
      data: categories.map(mapCategory),
      meta: { page, limit, total },
    };
  }

  async getCategory(id: string, actorUserId: string): Promise<CategoryDto> {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.get_category',
      entityType: 'categories',
      entityId: id,
    });

    return mapCategory(category);
  }

  async createCategory(dto: CreateCategoryDto, actorUserId: string): Promise<CategoryDto> {
    // Check slug uniqueness
    const existing = await this.prisma.category.findUnique({ where: { slug: dto.slug } });
    if (existing) {
      throw new ConflictException(`Category with slug '${dto.slug}' already exists`);
    }

    const created = await this.prisma.category.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        description: dto.description ?? null,
        isActive: dto.isActive ?? true,
        sortOrder: dto.sortOrder ?? 0,
      },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.create_category',
      entityType: 'categories',
      entityId: created.id,
      metadata: { name: created.name, slug: created.slug },
    });

    return mapCategory(created);
  }

  async updateCategory(id: string, dto: UpdateCategoryDto, actorUserId: string): Promise<CategoryDto> {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    if (dto.slug !== undefined && dto.slug !== category.slug) {
      const existing = await this.prisma.category.findUnique({ where: { slug: dto.slug } });
      if (existing) {
        throw new ConflictException(`Category with slug '${dto.slug}' already exists`);
      }
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        name: dto.name ?? category.name,
        slug: dto.slug ?? category.slug,
        description: dto.description ?? category.description,
        isActive: dto.isActive ?? category.isActive,
        sortOrder: dto.sortOrder ?? category.sortOrder,
      },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.update_category',
      entityType: 'categories',
      entityId: id,
    });

    return mapCategory(updated);
  }

  async deactivateCategory(id: string, actorUserId: string): Promise<{ id: string; deactivated: boolean }> {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    // Prevent deactivating a category that has products
    const productCount = await this.prisma.product.count({ where: { categoryId: id } });
    if (productCount > 0) {
      throw new BadRequestException(
        `Cannot deactivate category with ${productCount} associated product(s)`,
      );
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: { isActive: false },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.deactivate_category',
      entityType: 'categories',
      entityId: id,
    });

    return { id: updated.id, deactivated: true };
  }
}
