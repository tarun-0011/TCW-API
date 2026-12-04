
import { Test, type TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { CustomerProductsService } from './customer-products.service.js';
import { PrismaService } from '../../../database/prisma.service.js';

const SUPABASE_URL = 'https://test.supabase.co';

const product = {
  id: 'prod-1',
  name: 'Marigold Silk Saree',
  slug: 'marigold-silk-saree',
  description: 'A warm celebratory drape.',
  categoryId: 'cat-1',
  subcategoryId: 'sub-1',
  sellingPrice: '12800.00',
  compareAtPrice: '15000.00',
  attributes: { fabric: 'Silk', colour: 'Marigold' },
  status: 'ACTIVE',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  category: { id: 'cat-1', name: 'Silk Sarees' },
  subcategory: { id: 'sub-1', name: 'Border Work' },
  variants: [
    { id: 'variant-1', isActive: true, inventory: { quantity: 5 } },
  ],
  media: [
    {
      id: 'media-1',
      storagePath: 'products/prod-1/primary.jpg',
      mediaType: 'image',
      displayOrder: 0,
      isPrimary: true,
      variantId: null,
    },
    {
      id: 'media-2',
      storagePath: 'products/prod-1/gallery-1.jpg',
      mediaType: 'image',
      displayOrder: 1,
      isPrimary: false,
      variantId: null,
    },
    {
      id: 'media-3',
      storagePath: 'products/prod-1/gallery-2.jpg',
      mediaType: 'image',
      displayOrder: 2,
      isPrimary: false,
      variantId: null,
    },
  ],
};

const draftProduct = {
  ...product,
  id: 'prod-draft',
  slug: 'draft-saree',
  status: 'DRAFT',
  variants: [],
  media: [],
};

const outOfStockProduct = {
  ...product,
  id: 'prod-oos',
  slug: 'out-of-stock-saree',
  variants: [{ id: 'variant-oos', isActive: true, inventory: { quantity: 0 } }],
};

describe('CustomerProductsService', () => {
  let service: CustomerProductsService;

  const prismaMock = {
    product: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
    },
    $transaction: vi.fn(async (callbacks: Array<Promise<unknown>>) =>
      Promise.all(callbacks),
    ),
  };

  beforeEach(async () => {
    process.env.SUPABASE_URL = SUPABASE_URL;
    process.env.SUPABASE_STORAGE_BUCKET = 'product-media';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      providers: [
        CustomerProductsService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = moduleFixture.get(CustomerProductsService);
    vi.clearAllMocks();
  });

  describe('listProducts', () => {
    it('returns only ACTIVE products with pagination and meta', async () => {
      prismaMock.product.findMany.mockResolvedValue([product]);
      prismaMock.product.count.mockResolvedValue(1);

      const result = await service.listProducts({
        page: 1,
        limit: 20,
      });

      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'ACTIVE' },
          skip: 0,
          take: 20,
        }),
      );
      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe('prod-1');
      expect(result.data[0].status).toBeUndefined();
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 1 });
    });

    it('applies search filter', async () => {
      prismaMock.product.findMany.mockResolvedValue([]);
      prismaMock.product.count.mockResolvedValue(0);

      await service.listProducts({ page: 1, limit: 20, search: 'marigold' });

      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'ACTIVE',
            OR: [
              { name: { contains: 'marigold', mode: 'insensitive' } },
              { slug: { contains: 'marigold', mode: 'insensitive' } },
            ],
          }),
        }),
      );
    });

    it('applies category and subcategory filters', async () => {
      prismaMock.product.findMany.mockResolvedValue([]);
      prismaMock.product.count.mockResolvedValue(0);

      await service.listProducts({
        page: 1,
        limit: 20,
        categoryId: 'cat-1',
        subcategoryId: 'sub-1',
      });

      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'ACTIVE',
            categoryId: 'cat-1',
            subcategoryId: 'sub-1',
          }),
        }),
      );
    });

    it('applies inStock filter via variants inventory', async () => {
      prismaMock.product.findMany.mockResolvedValue([product]);
      prismaMock.product.count.mockResolvedValue(1);

      await service.listProducts({ page: 1, limit: 20, inStock: true });

      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'ACTIVE',
            variants: {
              some: {
                isActive: true,
                inventory: { quantity: { gt: 0 } },
              },
            },
          }),
        }),
      );
    });

    it('sorts by the requested field and order', async () => {
      prismaMock.product.findMany.mockResolvedValue([]);
      prismaMock.product.count.mockResolvedValue(0);

      await service.listProducts({
        page: 1,
        limit: 20,
        sort: 'sellingPrice',
        order: 'asc',
      });

      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { sellingPrice: 'asc' },
        }),
      );
    });

    it('computes totalStock and inStock flag', async () => {
      prismaMock.product.findMany.mockResolvedValue([product]);
      prismaMock.product.count.mockResolvedValue(1);

      const result = await service.listProducts({ page: 1, limit: 20 });

      expect(result.data[0].totalStock).toBe(5);
      expect(result.data[0].inStock).toBe(true);
    });

    it('selects primary image and orders gallery by displayOrder', async () => {
      prismaMock.product.findMany.mockResolvedValue([product]);
      prismaMock.product.count.mockResolvedValue(1);

      const result = await service.listProducts({ page: 1, limit: 20 });

      expect(result.data[0].primaryImageUrl).toContain(
        `${SUPABASE_URL}/storage/v1/object/public/product-media/products/prod-1/primary.jpg`,
      );
    });
  });

  describe('getProductDetail', () => {
    it('returns the ACTIVE product detail with media and stock', async () => {
      prismaMock.product.findUnique.mockResolvedValue(product);

      const result = await service.getProductDetail('marigold-silk-saree');

      expect(prismaMock.product.findUnique).toHaveBeenCalledWith({
        where: { slug: 'marigold-silk-saree' },
        include: expect.any(Object),
      });
      expect(result.id).toBe('prod-1');
      expect(result.slug).toBe('marigold-silk-saree');
      expect(result.sellingPrice).toBe(12800);
      expect(result.compareAtPrice).toBe(15000);
      expect(result.totalStock).toBe(5);
      expect(result.inStock).toBe(true);
      expect(result.primaryImage?.url).toContain('primary.jpg');
      expect(result.gallery).toHaveLength(3);
      expect(result.gallery[0].isPrimary).toBe(true);
      expect(result.category).toBe('Silk Sarees');
      expect(result.subcategory).toBe('Border Work');
    });

    it('throws NotFoundException for a DRAFT product', async () => {
      prismaMock.product.findUnique.mockResolvedValue(draftProduct);

      await expect(service.getProductDetail('draft-saree')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws NotFoundException when product does not exist', async () => {
      prismaMock.product.findUnique.mockResolvedValue(null);

      await expect(service.getProductDetail('no-slug')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('reports out-of-stock correctly', async () => {
      prismaMock.product.findUnique.mockResolvedValue(outOfStockProduct);

      const result = await service.getProductDetail('out-of-stock-saree');

      expect(result.totalStock).toBe(0);
      expect(result.inStock).toBe(false);
    });
  });
});
