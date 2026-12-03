import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import {
  calculatePurchaseTotal,
  getVolumeMeasurementLabel,
  groupIntakeByProduct,
  roundCurrency,
} from '../utils/inventory.utils.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';

const PURCHASE_DETAIL_INCLUDE = {
  distributor: {
    select: {
      id: true,
      name: true,
      RIF: true,
      phone_number: true,
      email: true,
    },
  },
  inventory_batch: {
    orderBy: { id: 'asc' },
    include: {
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
    },
  },
};

const formatPurchase = (purchase) => ({
  ...purchase,
  inventory_batch: purchase.inventory_batch.map((batch) => ({
    ...batch,
    product: batch.product
      ? {
          ...batch.product,
          sale_stock: batch.product.sale_stock ?? 0,
          measurement_label: getVolumeMeasurementLabel(batch.product.measurement),
        }
      : null,
  })),
});

export const createInventoryPurchase = async ({
  distributor_id,
  date_time,
  items,
}) => {
  const now = new Date();
  const purchaseDate = date_time ?? now;

  const purchase = await prisma.$transaction(async (tx) => {
    const distributor = await tx.distributor.findUnique({
      where: { id: distributor_id },
      select: { id: true },
    });

    if (!distributor) {
      throw new AppError(`Distributor with id ${distributor_id} not found`, 404);
    }

    const intakeByProduct = groupIntakeByProduct(items);
    const productIds = Array.from(intakeByProduct.keys());

    const products = await tx.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, sale_stock: true },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));
    const missingIds = productIds.filter((id) => !productMap.has(id));

    if (missingIds.length > 0) {
      throw new AppError(
        `Product(s) not found for id(s): ${missingIds.join(', ')}`,
        404
      );
    }

    const total = calculatePurchaseTotal(items);

    const createdHeader = await tx.inventory_purchase.create({
      data: {
        distributor_id,
        date_time: purchaseDate,
        total,
        created_at: now,
      },
    });

    await tx.inventory_batch.createMany({
      data: items.map((item) => ({
        purchase_id: createdHeader.id,
        product_id: item.product_id,
        unitary_price: roundCurrency(item.unitary_price),
        product_intake: item.product_intake,
        available_quantity: item.product_intake,
        created_at: now,
      })),
    });

    for (const [productId, addedQty] of intakeByProduct.entries()) {
      const currentSaleStock = productMap.get(productId).sale_stock ?? 0;
      await tx.product.update({
        where: { id: productId },
        data: {
          sale_stock: currentSaleStock + addedQty,
          updated_at: now,
        },
      });
    }

    return tx.inventory_purchase.findUnique({
      where: { id: createdHeader.id },
      include: PURCHASE_DETAIL_INCLUDE,
    });
  });

  return formatPurchase(purchase);
};

export const listInventoryPurchases = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};
  if (query.distributor_id !== undefined) {
    where.distributor_id = query.distributor_id;
  }

  if (query.from_date || query.to_date) {
    where.date_time = {
      ...(query.from_date ? { gte: query.from_date } : {}),
      ...(query.to_date ? { lte: query.to_date } : {}),
    };
  }

  const [items, total] = await Promise.all([
    prisma.inventory_purchase.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ date_time: 'desc' }, { id: 'desc' }],
      include: {
        distributor: {
          select: {
            id: true,
            name: true,
            RIF: true,
          },
        },
        _count: {
          select: { inventory_batch: true },
        },
      },
    }),
    prisma.inventory_purchase.count({ where }),
  ]);

  return buildPaginatedResponse(items, total, { page, limit });
};

export const getInventoryPurchaseById = async (id) => {
  const purchase = await prisma.inventory_purchase.findUnique({
    where: { id },
    include: PURCHASE_DETAIL_INCLUDE,
  });

  if (!purchase) {
    throw new AppError(`Inventory purchase with id ${id} not found`, 404);
  }

  return formatPurchase(purchase);
};

export const deleteInventoryPurchase = async (id) => {
  await prisma.$transaction(async (tx) => {
    const purchase = await tx.inventory_purchase.findUnique({
      where: { id },
      include: {
        inventory_batch: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sale_stock: true,
              },
            },
          },
        },
      },
    });

    if (!purchase) {
      throw new AppError(`Inventory purchase with id ${id} not found`, 404);
    }

    const modifiedBatch = purchase.inventory_batch.find(
      (batch) => batch.available_quantity !== batch.product_intake
    );

    if (modifiedBatch) {
      throw new AppError(
        `Cannot delete purchase ${id} because batch ${modifiedBatch.id} has already been partially consumed or adjusted`,
        409
      );
    }

    const intakeByProduct = new Map();
    const productSaleStock = new Map();

    for (const batch of purchase.inventory_batch) {
      if (batch.product_id !== null && batch.product) {
        intakeByProduct.set(
          batch.product_id,
          (intakeByProduct.get(batch.product_id) ?? 0) + batch.product_intake
        );
        productSaleStock.set(batch.product_id, batch.product.sale_stock ?? 0);
      }
    }

    const now = new Date();
    for (const [productId, intakeQty] of intakeByProduct.entries()) {
      const currentSaleStock = productSaleStock.get(productId) ?? 0;
      if (currentSaleStock < intakeQty) {
        throw new AppError(
          `Cannot revert purchase ${id}: product ${productId} sale_stock (${currentSaleStock}) is lower than purchase intake (${intakeQty})`,
          409
        );
      }

      await tx.product.update({
        where: { id: productId },
        data: {
          sale_stock: currentSaleStock - intakeQty,
          updated_at: now,
        },
      });
    }

    await tx.inventory_batch.deleteMany({
      where: { purchase_id: id },
    });

    await tx.inventory_purchase.delete({
      where: { id },
    });
  });
};
