import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import {
  getVolumeMeasurementLabel,
  roundCurrency,
} from '../utils/inventory.utils.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';

const PRODUCT_INCLUDE = {
  brand: {
    select: {
      id: true,
      name: true,
    },
  },
};

export const formatProduct = (product, warehouseStock = 0) => ({
  id: product.id,
  bar_code: product.bar_code,
  name: product.name,
  brand_id: product.brand_id,
  brand: product.brand ?? null,
  type: product.type,
  measurement: product.measurement,
  measurement_label: getVolumeMeasurementLabel(product.measurement),
  current_selling_price: product.current_selling_price,
  sale_stock: product.sale_stock ?? 0,
  warehouse_stock: warehouseStock,
  created_at: product.created_at,
  updated_at: product.updated_at,
});

const getWarehouseStockMap = async (productIds, db = prisma) => {
  const stockMap = new Map();
  if (!productIds.length) {
    return stockMap;
  }

  const grouped = await db.inventory_batch.groupBy({
    by: ['product_id'],
    where: {
      product_id: { in: productIds },
    },
    _sum: {
      available_quantity: true,
    },
  });

  for (const row of grouped) {
    if (row.product_id !== null) {
      stockMap.set(row.product_id, row._sum.available_quantity ?? 0);
    }
  }

  return stockMap;
};

const getSingleWarehouseStock = async (productId, db = prisma) => {
  const agg = await db.inventory_batch.aggregate({
    where: { product_id: productId },
    _sum: { available_quantity: true },
  });

  return agg._sum.available_quantity ?? 0;
};

const assertBrandExists = async (brandId, db = prisma) => {
  const brand = await db.brand.findUnique({ where: { id: brandId } });
  if (!brand) {
    throw new AppError(`Brand with id ${brandId} not found`, 404);
  }
};

export const createProduct = async (data) => {
  if (data.brand_id !== undefined && data.brand_id !== null) {
    await assertBrandExists(data.brand_id);
  }

  const created = await prisma.product.create({
    data: {
      bar_code: data.bar_code ?? null,
      name: data.name,
      brand_id: data.brand_id ?? null,
      type: data.type ?? null,
      measurement: data.measurement ?? null,
      current_selling_price: roundCurrency(data.current_selling_price),
      sale_stock: 0,
      created_at: new Date(),
    },
    include: PRODUCT_INCLUDE,
  });

  return formatProduct(created, 0);
};

export const listProducts = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};

  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { bar_code: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  if (query.brand_id !== undefined) {
    where.brand_id = query.brand_id;
  }

  if (query.type !== undefined) {
    where.type = query.type;
  }

  if (query.measurement !== undefined) {
    where.measurement = query.measurement;
  }

  if (query.in_stock_only === true) {
    where.sale_stock = { gt: 0 };
  }

  if (query.min_price !== undefined || query.max_price !== undefined) {
    where.current_selling_price = {
      ...(query.min_price !== undefined ? { gte: query.min_price } : {}),
      ...(query.max_price !== undefined ? { lte: query.max_price } : {}),
    };
  }

  const sortBy = query.sort_by ?? 'created_at';
  const sortOrder = query.sort_order ?? 'desc';

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ [sortBy]: sortOrder }, { id: 'asc' }],
      include: PRODUCT_INCLUDE,
    }),
    prisma.product.count({ where }),
  ]);

  const stockMap = await getWarehouseStockMap(products.map((p) => p.id));
  const items = products.map((product) =>
    formatProduct(product, stockMap.get(product.id) ?? 0)
  );

  return buildPaginatedResponse(items, total, { page, limit });
};

export const getProductById = async (id) => {
  const product = await prisma.product.findUnique({
    where: { id },
    include: PRODUCT_INCLUDE,
  });

  if (!product) {
    throw new AppError(`Product with id ${id} not found`, 404);
  }

  const warehouseStock = await getSingleWarehouseStock(product.id);
  return formatProduct(product, warehouseStock);
};

export const getProductByBarcode = async (barCode) => {
  const product = await prisma.product.findUnique({
    where: { bar_code: barCode },
    include: PRODUCT_INCLUDE,
  });

  if (!product) {
    throw new AppError(`Product with bar_code '${barCode}' not found`, 404);
  }

  const warehouseStock = await getSingleWarehouseStock(product.id);
  return formatProduct(product, warehouseStock);
};

export const updateProduct = async (id, data) => {
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(`Product with id ${id} not found`, 404);
  }

  if (data.brand_id !== undefined && data.brand_id !== null) {
    await assertBrandExists(data.brand_id);
  }

  const updateData = { updated_at: new Date() };
  if (data.bar_code !== undefined) updateData.bar_code = data.bar_code;
  if (data.name !== undefined) updateData.name = data.name;
  if (data.brand_id !== undefined) updateData.brand_id = data.brand_id;
  if (data.type !== undefined) updateData.type = data.type;
  if (data.measurement !== undefined) updateData.measurement = data.measurement;
  if (data.current_selling_price !== undefined) {
    updateData.current_selling_price = roundCurrency(data.current_selling_price);
  }

  const updated = await prisma.product.update({
    where: { id },
    data: updateData,
    include: PRODUCT_INCLUDE,
  });

  const warehouseStock = await getSingleWarehouseStock(updated.id);
  return formatProduct(updated, warehouseStock);
};

export const updateProductSaleStock = async (id, { sale_stock }) => {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.product.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(`Product with id ${id} not found`, 404);
    }

    const warehouseStock = await getSingleWarehouseStock(id, tx);

    if (sale_stock > warehouseStock) {
      throw new AppError(
        `sale_stock (${sale_stock}) cannot exceed available physical batch stock (${warehouseStock})`,
        400
      );
    }

    const updated = await tx.product.update({
      where: { id },
      data: {
        sale_stock,
        updated_at: new Date(),
      },
      include: PRODUCT_INCLUDE,
    });

    return formatProduct(updated, warehouseStock);
  });
};

export const deleteProduct = async (id) => {
  const existing = await prisma.product.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          inventory_batch: true,
          cart_item: true,
          sale_detail: true,
          recipe_detail: true,
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(`Product with id ${id} not found`, 404);
  }

  const { inventory_batch, cart_item, sale_detail, recipe_detail } = existing._count;
  const totalRefs = inventory_batch + cart_item + sale_detail + recipe_detail;

  if (totalRefs > 0) {
    throw new AppError(
      `Cannot delete product '${existing.name}' because it is referenced by existing batches, carts, sales, or recipes`,
      409
    );
  }

  await prisma.product.delete({ where: { id } });
};
