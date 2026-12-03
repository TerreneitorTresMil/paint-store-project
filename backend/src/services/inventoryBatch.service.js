import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { getVolumeMeasurementLabel } from '../utils/inventory.utils.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';

const BATCH_INCLUDE = {
  product: {
    select: {
      id: true,
      bar_code: true,
      name: true,
      type: true,
      measurement: true,
      sale_stock: true,
      current_selling_price: true,
    },
  },
  inventory_purchase: {
    select: {
      id: true,
      date_time: true,
      distributor_id: true,
      distributor: {
        select: {
          id: true,
          name: true,
          RIF: true,
        },
      },
    },
  },
};

const formatBatch = (batch) => ({
  ...batch,
  product: batch.product
    ? {
        ...batch.product,
        sale_stock: batch.product.sale_stock ?? 0,
        measurement_label: getVolumeMeasurementLabel(batch.product.measurement),
      }
    : null,
});

export const listInventoryBatches = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};
  if (query.product_id !== undefined) {
    where.product_id = query.product_id;
  }
  if (query.purchase_id !== undefined) {
    where.purchase_id = query.purchase_id;
  }
  if (query.distributor_id !== undefined) {
    where.inventory_purchase = {
      distributor_id: query.distributor_id,
    };
  }
  if (query.in_stock_only === true) {
    where.available_quantity = { gt: 0 };
  }

  const [batches, total] = await Promise.all([
    prisma.inventory_batch.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      include: BATCH_INCLUDE,
    }),
    prisma.inventory_batch.count({ where }),
  ]);

  return buildPaginatedResponse(batches.map(formatBatch), total, { page, limit });
};

export const getInventoryBatchById = async (id) => {
  const batch = await prisma.inventory_batch.findUnique({
    where: { id },
    include: BATCH_INCLUDE,
  });

  if (!batch) {
    throw new AppError(`Inventory batch with id ${id} not found`, 404);
  }

  return formatBatch(batch);
};

export const adjustInventoryBatch = async (id, { available_quantity }) => {
  const updatedBatch = await prisma.$transaction(async (tx) => {
    const existing = await tx.inventory_batch.findUnique({
      where: { id },
      include: {
        product: {
          select: {
            id: true,
            sale_stock: true,
          },
        },
      },
    });

    if (!existing) {
      throw new AppError(`Inventory batch with id ${id} not found`, 404);
    }

    if (available_quantity > existing.product_intake) {
      throw new AppError(
        `available_quantity (${available_quantity}) cannot exceed batch product_intake (${existing.product_intake})`,
        400
      );
    }

    const delta = available_quantity - existing.available_quantity;
    if (delta === 0) {
      return tx.inventory_batch.findUnique({
        where: { id },
        include: BATCH_INCLUDE,
      });
    }

    const now = new Date();
    await tx.inventory_batch.update({
      where: { id },
      data: {
        available_quantity,
        updated_at: now,
      },
    });

    if (existing.product_id !== null && existing.product) {
      const agg = await tx.inventory_batch.aggregate({
        where: { product_id: existing.product_id },
        _sum: { available_quantity: true },
      });
      const newWarehouseStock = agg._sum.available_quantity ?? 0;
      const currentSaleStock = existing.product.sale_stock ?? 0;

      // Keep 0 <= sale_stock <= SUM(inventory_batch.available_quantity)
      let nextSaleStock;
      if (delta < 0) {
        nextSaleStock = Math.min(currentSaleStock, newWarehouseStock);
      } else {
        nextSaleStock = Math.min(currentSaleStock + delta, newWarehouseStock);
      }

      if (nextSaleStock !== currentSaleStock || existing.product.sale_stock === null) {
        await tx.product.update({
          where: { id: existing.product_id },
          data: {
            sale_stock: Math.max(0, nextSaleStock),
            updated_at: now,
          },
        });
      }
    }

    return tx.inventory_batch.findUnique({
      where: { id },
      include: BATCH_INCLUDE,
    });
  });

  return formatBatch(updatedBatch);
};
