
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  AnalyticsOverviewResponse,
  AnalyticsInventoryResponse,
} from './dto/analytics.dto.js';

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getOverview(actorUserId: string): Promise<AnalyticsOverviewResponse> {
    const [
      totalProducts,
      activeProducts,
      draftProducts,
      archivedProducts,
      totalStockUnitsAgg,
      allInventories,
      totalVideos,
      publishedVideos,
      draftVideos,
      processingVideos,
      failedVideos,
    ] = await Promise.all([
      this.prisma.product.count(),
      this.prisma.product.count({ where: { status: 'ACTIVE' } }),
      this.prisma.product.count({ where: { status: 'DRAFT' } }),
      this.prisma.product.count({ where: { status: 'ARCHIVED' } }),
      this.prisma.inventory.aggregate({
        _sum: { quantity: true },
      }),
      this.prisma.inventory.findMany({
        select: { quantity: true, lowStockThreshold: true },
      }),
      this.prisma.watchVideo.count(),
      this.prisma.watchVideo.count({ where: { publicationStatus: 'PUBLISHED' } }),
      this.prisma.watchVideo.count({ where: { publicationStatus: 'DRAFT' } }),
      this.prisma.watchVideo.count({ where: { processingStatus: 'PROCESSING' } }),
      this.prisma.watchVideo.count({ where: { processingStatus: 'FAILED' } }),
    ]);

    let lowStockVariants = 0;
    let outOfStockVariants = 0;

    for (const inv of allInventories) {
      if (inv.quantity === 0) {
        outOfStockVariants++;
      } else if (inv.quantity <= inv.lowStockThreshold) {
        lowStockVariants++;
      }
    }

    const attention: AnalyticsOverviewResponse['attention'] = [];

    if (lowStockVariants > 0) {
      attention.push({
        type: 'low_stock',
        title: 'Low-stock variants',
        count: lowStockVariants,
        severity: lowStockVariants > 10 ? 'high' : 'medium',
      });
    }

    if (outOfStockVariants > 0) {
      attention.push({
        type: 'out_of_stock',
        title: 'Out-of-stock variants',
        count: outOfStockVariants,
        severity: 'high',
      });
    }

    if (failedVideos > 0) {
      attention.push({
        type: 'failed_videos',
        title: 'Failed video uploads',
        count: failedVideos,
        severity: 'high',
      });
    }

    const incompleteDrafts = draftProducts + draftVideos;
    if (incompleteDrafts > 0) {
      attention.push({
        type: 'incomplete_drafts',
        title: 'Incomplete drafts',
        count: incompleteDrafts,
        severity: 'low',
      });
    }

    await this.audit.log({
      actorUserId,
      action: 'admin.get_analytics_overview',
      entityType: 'analytics',
      metadata: {
        totalProducts,
        activeProducts,
        totalStockUnits: totalStockUnitsAgg._sum.quantity ?? 0,
        totalVideos,
        publishedVideos,
      },
    });

    return {
      totalProducts,
      activeProducts,
      draftProducts,
      archivedProducts,
      totalStockUnits: totalStockUnitsAgg._sum.quantity ?? 0,
      lowStockVariants,
      outOfStockVariants,
      totalVideos,
      publishedVideos,
      draftVideos,
      processingVideos,
      failedVideos,
      attention,
    };
  }

  async getInventory(actorUserId: string): Promise<AnalyticsInventoryResponse> {
    const inventories = await this.prisma.inventory.findMany({
      include: {
        variant: {
          include: {
            product: true,
          },
        },
      },
    });

    let totalStockUnits = 0;
    let lowStockVariants = 0;
    let outOfStockVariants = 0;
    let inStockVariants = 0;

    const stockRanges = [
      { range: '0', count: 0, units: 0 },
      { range: '1-10', count: 0, units: 0 },
      { range: '11-50', count: 0, units: 0 },
      { range: '51-100', count: 0, units: 0 },
      { range: '100+', count: 0, units: 0 },
    ];

    const lowStockItems: AnalyticsInventoryResponse['topLowStock'] = [];

    for (const inv of inventories) {
      const qty = inv.quantity;
      totalStockUnits += qty;

      if (qty === 0) {
        outOfStockVariants++;
      } else if (qty <= inv.lowStockThreshold) {
        lowStockVariants++;
        lowStockItems.push({
          variantId: inv.variantId,
          productName: inv.variant.product.name,
          sku: inv.variant.sku,
          variantName: inv.variant.name,
          quantity: qty,
          threshold: inv.lowStockThreshold,
        });
      } else {
        inStockVariants++;
      }

      if (qty === 0) {
        stockRanges[0].count++;
      } else if (qty <= 10) {
        stockRanges[1].count++;
        stockRanges[1].units += qty;
      } else if (qty <= 50) {
        stockRanges[2].count++;
        stockRanges[2].units += qty;
      } else if (qty <= 100) {
        stockRanges[3].count++;
        stockRanges[3].units += qty;
      } else {
        stockRanges[4].count++;
        stockRanges[4].units += qty;
      }
    }

    lowStockItems.sort((a, b) => a.quantity - b.quantity);
    const topLowStock = lowStockItems.slice(0, 10);

    await this.audit.log({
      actorUserId,
      action: 'admin.get_analytics_inventory',
      entityType: 'analytics',
      metadata: {
        totalStockUnits,
        lowStockVariants,
        outOfStockVariants,
        inStockVariants,
      },
    });

    return {
      totalStockUnits,
      lowStockVariants,
      outOfStockVariants,
      inStockVariants,
      stockDistribution: stockRanges.filter((r) => r.count > 0),
      topLowStock,
    };
  }
}
