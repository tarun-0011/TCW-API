import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  SubcategoryDto,
  CreateSubcategoryDto,
  UpdateSubcategoryDto,
  SubcategoryListQueryDto,
} from './dto/subcategories.dto.js';

function mapSubcategory(dto: {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}): SubcategoryDto {
  return {
    id: dto.id,
    categoryId: dto.categoryId,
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
export class SubcategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listSubcategories(query: SubcategoryListQueryDto, actorUserId: string) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { slug: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const [subcategories, total] = await this.prisma.$transaction([
      this.prisma.subcategory.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: { category: true },
      }),
      this.prisma.subcategory.count({ where }),
    ]);

    await this.audit.log({
      actorUserId,
      action: 'admin.list_subcategories',
      entityType: 'subcategories',
      metadata: { page, limit, total, search: query.search ?? null, categoryId: query.categoryId ?? null },
    });

    return {
      data: subcategories.map(mapSubcategory),
      meta: { page, limit, total },
    };
  }

  async getSubcategory(id: string, actorUserId: string): Promise<SubcategoryDto> {
    const subcategory = await this.prisma.subcategory.findUnique({ where: { id } });
    if (!subcategory) {
      throw new NotFoundException('Subcategory not found');
    }

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.get_subcategory',
      entityType: 'subcategories',
      entityId: id,
    });

    return mapSubcategory(subcategory);
  }

  async createSubcategory(dto: CreateSubcategoryDto, actorUserId: string): Promise<SubcategoryDto> {
    // Verify parent category exists
    const category = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
    if (!category) {
      throw new NotFoundException('Parent category not found');
    }

    // Check slug uniqueness within category
    const existing = await this.prisma.subcategory.findFirst({
      where: { categoryId: dto.categoryId, slug: dto.slug },
    });
    if (existing) {
      throw new ConflictException(
        `Subcategory with slug '${dto.slug}' already exists in this category`,
      );
    }

    const created = await this.prisma.subcategory.create({
      data: {
        categoryId: dto.categoryId,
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
      action: 'admin.create_subcategory',
      entityType: 'subcategories',
      entityId: created.id,
      metadata: { name: created.name, slug: created.slug, categoryId: created.categoryId },
    });

    return mapSubcategory(created);
  }

  async updateSubcategory(id: string, dto: UpdateSubcategoryDto, actorUserId: string): Promise<SubcategoryDto> {
    const subcategory = await this.prisma.subcategory.findUnique({ where: { id } });
    if (!subcategory) {
      throw new NotFoundException('Subcategory not found');
    }

    if (dto.categoryId !== undefined && dto.categoryId !== subcategory.categoryId) {
      const category = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
      if (!category) {
        throw new NotFoundException('Parent category not found');
      }
    }

    if (dto.slug !== undefined || dto.categoryId !== undefined) {
      const existing = await this.prisma.subcategory.findFirst({
        where: {
          categoryId: dto.categoryId ?? subcategory.categoryId,
          slug: dto.slug ?? subcategory.slug,
          id: { not: id },
        },
      });
      if (existing) {
        throw new ConflictException(
          `Subcategory with slug '${dto.slug ?? subcategory.slug}' already exists in this category`,
        );
      }
    }

    const updated = await this.prisma.subcategory.update({
      where: { id },
      data: {
        categoryId: dto.categoryId ?? subcategory.categoryId,
        name: dto.name ?? subcategory.name,
        slug: dto.slug ?? subcategory.slug,
        description: dto.description ?? subcategory.description,
        isActive: dto.isActive ?? subcategory.isActive,
        sortOrder: dto.sortOrder ?? subcategory.sortOrder,
      },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.update_subcategory',
      entityType: 'subcategories',
      entityId: id,
    });

    return mapSubcategory(updated);
  }

  async deactivateSubcategory(id: string, actorUserId: string): Promise<{ id: string; deactivated: boolean }> {
    const subcategory = await this.prisma.subcategory.findUnique({ where: { id } });
    if (!subcategory) {
      throw new NotFoundException('Subcategory not found');
    }

    // Prevent deactivating a subcategory that has products
    const productCount = await this.prisma.product.count({ where: { subcategoryId: id } });
    if (productCount > 0) {
      throw new BadRequestException(
        `Cannot deactivate subcategory with ${productCount} associated product(s)`,
      );
    }

    const updated = await this.prisma.subcategory.update({
      where: { id },
      data: { isActive: false },
    });

    await this.audit.log({
      actorUserId,
      targetUserId: null,
      action: 'admin.deactivate_subcategory',
      entityType: 'subcategories',
      entityId: id,
    });

    return { id: updated.id, deactivated: true };
  }

  async validateSubcategoryBelongsToCategory(
    categoryId: string,
    subcategoryId: string | null,
  ): Promise<void> {
    if (!subcategoryId) {
      return;
    }

    const subcategory = await this.prisma.subcategory.findUnique({
      where: { id: subcategoryId },
    });
    if (!subcategory) {
      throw new BadRequestException('Subcategory not found');
    }

    if (subcategory.categoryId !== categoryId) {
      throw new BadRequestException(
        'Subcategory does not belong to the selected category',
      );
    }
  }
}
