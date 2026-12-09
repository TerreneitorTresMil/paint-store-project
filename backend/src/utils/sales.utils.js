import env from '../config/env.js';
import { AppError } from './appError.js';
import { roundCurrency } from './inventory.utils.js';

const PERCENT_TOLERANCE = 0.001;

export const calculateLineExtraPrice = ({
  quantity,
  unitaryFrozenPrice,
  extraRate = env.customColorExtraRate,
}) => {
  const lineAmount = Number(quantity) * Number(unitaryFrozenPrice);
  return roundCurrency(lineAmount * Number(extraRate));
};

export const calculateSaleTotals = (lines, taxRate = env.taxRate) => {
  let itemsSubtotal = 0;
  let extraPriceTotal = 0;

  for (const line of lines) {
    itemsSubtotal += Number(line.quantity) * Number(line.unitary_frozen_price);
    extraPriceTotal += Number(line.extra_price ?? 0);
  }

  const roundedItemsSubtotal = roundCurrency(itemsSubtotal);
  const roundedExtraPriceTotal = roundCurrency(extraPriceTotal);
  const subtotal = roundCurrency(roundedItemsSubtotal + roundedExtraPriceTotal);
  const taxes = roundCurrency(subtotal * Number(taxRate));
  const total = roundCurrency(subtotal + taxes);

  return {
    items_subtotal: roundedItemsSubtotal,
    extra_price_total: roundedExtraPriceTotal,
    subtotal,
    tax_rate: Number(taxRate),
    taxes,
    total,
  };
};

export const recalculateSaleTotalsTx = async (tx, saleId, now = new Date()) => {
  const details = await tx.sale_detail.findMany({
    where: { sale_id: saleId },
    select: {
      quantity: true,
      unitary_frozen_price: true,
      prepared_recipe: {
        select: { extra_price: true },
      },
    },
  });

  const totals = calculateSaleTotals(
    details.map((detail) => ({
      quantity: detail.quantity,
      unitary_frozen_price: detail.unitary_frozen_price,
      extra_price: detail.prepared_recipe?.extra_price ?? 0,
    }))
  );

  await tx.sale.update({
    where: { id: saleId },
    data: {
      subtotal: totals.subtotal,
      taxes: totals.taxes,
      total: totals.total,
      updated_at: now,
    },
  });

  return totals;
};

/**
 * Validates custom recipe base ingredients against PostgreSQL:
 * - No duplicate base product IDs
 * - Sum of percentages equals 100
 * - Every base exists, has type === 'base', and has available stock
 */
export const validateRecipeBases = async (db, bases) => {
  if (!Array.isArray(bases) || bases.length === 0) {
    throw new AppError('At least one base product is required for a prepared recipe', 400);
  }

  const seenIds = new Set();
  let totalPercent = 0;

  for (const entry of bases) {
    if (seenIds.has(entry.product_id)) {
      throw new AppError(
        `Duplicate base product_id ${entry.product_id} in recipe bases`,
        400
      );
    }
    seenIds.add(entry.product_id);
    totalPercent += Number(entry.percent);
  }

  if (Math.abs(totalPercent - 100) > PERCENT_TOLERANCE) {
    throw new AppError(
      `Sum of base percentages must equal 100 (received ${roundCurrency(totalPercent)})`,
      400
    );
  }

  const baseIds = Array.from(seenIds);
  const products = await db.product.findMany({
    where: { id: { in: baseIds } },
    select: {
      id: true,
      name: true,
      type: true,
      sale_stock: true,
      current_selling_price: true,
      measurement: true,
    },
  });

  const productMap = new Map(products.map((p) => [p.id, p]));
  const missingIds = baseIds.filter((id) => !productMap.has(id));
  if (missingIds.length > 0) {
    throw new AppError(
      `Base product(s) not found for id(s): ${missingIds.join(', ')}`,
      404
    );
  }

  const batchSums = await db.inventory_batch.groupBy({
    by: ['product_id'],
    where: { product_id: { in: baseIds } },
    _sum: { available_quantity: true },
  });
  const warehouseMap = new Map(
    batchSums.map((row) => [row.product_id, row._sum.available_quantity ?? 0])
  );

  for (const id of baseIds) {
    const baseProduct = productMap.get(id);
    if (baseProduct.type !== 'base') {
      throw new AppError(
        `Product '${baseProduct.name}' (id ${id}) must have type 'base' to be used in a recipe`,
        400
      );
    }

    const saleStock = baseProduct.sale_stock ?? 0;
    const warehouseStock = warehouseMap.get(id) ?? 0;
    if (saleStock <= 0 || warehouseStock <= 0) {
      throw new AppError(
        `Base product '${baseProduct.name}' (id ${id}) is currently out of stock`,
        409
      );
    }
  }

  return productMap;
};

/**
 * Deducts `quantity` units from both `product.sale_stock` and
 * `inventory_batch.available_quantity` in FIFO order inside a transaction,
 * preserving the invariant 0 <= sale_stock <= SUM(inventory_batch.available_quantity).
 */
export const deductProductAndBatchesFIFO = async (tx, productId, quantity, now) => {
  const product = await tx.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      name: true,
      type: true,
      sale_stock: true,
      current_selling_price: true,
    },
  });

  if (!product) {
    throw new AppError(`Product with id ${productId} not found`, 404);
  }

  const currentSaleStock = product.sale_stock ?? 0;
  if (currentSaleStock < quantity) {
    throw new AppError(
      `Insufficient sale stock for '${product.name}' (id ${productId}): requested ${quantity}, available ${currentSaleStock}`,
      409
    );
  }

  const batches = await tx.inventory_batch.findMany({
    where: {
      product_id: productId,
      available_quantity: { gt: 0 },
    },
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      available_quantity: true,
    },
  });

  const warehouseStock = batches.reduce((acc, b) => acc + b.available_quantity, 0);
  if (warehouseStock < quantity) {
    throw new AppError(
      `Insufficient warehouse batch stock for '${product.name}' (id ${productId}): requested ${quantity}, available ${warehouseStock}`,
      409
    );
  }

  let remaining = quantity;
  for (const batch of batches) {
    if (remaining <= 0) break;
    const deductQty = Math.min(batch.available_quantity, remaining);
    await tx.inventory_batch.update({
      where: { id: batch.id },
      data: {
        available_quantity: batch.available_quantity - deductQty,
        updated_at: now,
      },
    });
    remaining -= deductQty;
  }

  await tx.product.update({
    where: { id: productId },
    data: {
      sale_stock: currentSaleStock - quantity,
      updated_at: now,
    },
  });

  return product;
};

/**
 * Restores `product.sale_stock` and `inventory_batch.available_quantity` when
 * cancelling a `processing` sale.
 */
export const restoreProductAndBatches = async (tx, saleDetails, now) => {
  const qtyByProduct = new Map();
  for (const detail of saleDetails) {
    qtyByProduct.set(
      detail.product_id,
      (qtyByProduct.get(detail.product_id) ?? 0) + detail.quantity
    );
  }

  for (const [productId, restoreQty] of qtyByProduct.entries()) {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true, sale_stock: true },
    });
    if (!product) continue;

    const batches = await tx.inventory_batch.findMany({
      where: { product_id: productId },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      select: { id: true, product_intake: true, available_quantity: true },
    });

    let remaining = restoreQty;
    for (const batch of batches) {
      if (remaining <= 0) break;
      const capacity = Math.max(0, batch.product_intake - batch.available_quantity);
      if (capacity <= 0) continue;

      const addBack = Math.min(capacity, remaining);
      await tx.inventory_batch.update({
        where: { id: batch.id },
        data: {
          available_quantity: batch.available_quantity + addBack,
          updated_at: now,
        },
      });
      remaining -= addBack;
    }

    const agg = await tx.inventory_batch.aggregate({
      where: { product_id: productId },
      _sum: { available_quantity: true },
    });
    const newWarehouseStock = agg._sum.available_quantity ?? 0;
    const nextSaleStock = Math.min(
      (product.sale_stock ?? 0) + restoreQty,
      newWarehouseStock
    );

    await tx.product.update({
      where: { id: productId },
      data: {
        sale_stock: Math.max(0, nextSaleStock),
        updated_at: now,
      },
    });
  }
};
