import env from '../config/env.js';
import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import {
  getVolumeMeasurementLabel,
  roundCurrency,
} from '../utils/inventory.utils.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';
import {
  calculateLineExtraPrice,
  calculateSaleTotals,
  recalculateSaleTotalsTx,
  validateRecipeBases,
} from '../utils/sales.utils.js';

const RECIPE_INCLUDE = {
  sale_detail: {
    select: {
      id: true,
      sale_id: true,
      product_id: true,
      quantity: true,
      unitary_frozen_price: true,
      product: {
        select: {
          id: true,
          bar_code: true,
          name: true,
          type: true,
          measurement: true,
        },
      },
      sale: {
        select: {
          id: true,
          customer_id: true,
          employee_id: true,
          status: true,
          date_time: true,
        },
      },
    },
  },
  recipe_detail: {
    orderBy: { id: 'asc' },
    include: {
      product: {
        select: {
          id: true,
          bar_code: true,
          name: true,
          type: true,
          measurement: true,
          current_selling_price: true,
          sale_stock: true,
        },
      },
    },
  },
};

const formatRecipe = (recipe) => ({
  id: recipe.id,
  sale_detail_id: recipe.sale_detail_id,
  hex_color_id: recipe.hex_color_id,
  color_name_client: recipe.color_name_client,
  extra_price: roundCurrency(recipe.extra_price),
  created_at: recipe.created_at,
  updated_at: recipe.updated_at,
  sale_detail: recipe.sale_detail
    ? {
        ...recipe.sale_detail,
        product: recipe.sale_detail.product
          ? {
              ...recipe.sale_detail.product,
              measurement_label: getVolumeMeasurementLabel(
                recipe.sale_detail.product.measurement
              ),
            }
          : null,
      }
    : null,
  recipe_detail: (recipe.recipe_detail ?? []).map((rd) => ({
    ...rd,
    product: rd.product
      ? {
          ...rd.product,
          sale_stock: rd.product.sale_stock ?? 0,
          measurement_label: getVolumeMeasurementLabel(rd.product.measurement),
        }
      : null,
  })),
});

export const previewRecipe = async ({
  product_id,
  quantity = 1,
  hex_color_id,
  color_name_client,
  bases,
}) => {
  const product = await prisma.product.findUnique({
    where: { id: product_id },
    select: {
      id: true,
      name: true,
      type: true,
      measurement: true,
      current_selling_price: true,
      sale_stock: true,
    },
  });

  if (!product) {
    throw new AppError(`Product with id ${product_id} not found`, 404);
  }

  if (product.type === 'tool') {
    throw new AppError(
      `Cannot create a custom paint recipe for tool product '${product.name}'`,
      400
    );
  }

  const availableStock = product.sale_stock ?? 0;
  if (availableStock < quantity) {
    throw new AppError(
      `Insufficient stock for '${product.name}': requested ${quantity}, available ${availableStock}`,
      409
    );
  }

  const baseMap = await validateRecipeBases(prisma, bases);
  const unitaryFrozenPrice = roundCurrency(product.current_selling_price);
  const extraPrice = calculateLineExtraPrice({
    quantity,
    unitaryFrozenPrice,
  });

  const totals = calculateSaleTotals([
    {
      quantity,
      unitary_frozen_price: unitaryFrozenPrice,
      extra_price: extraPrice,
    },
  ]);

  return {
    product: {
      ...product,
      sale_stock: availableStock,
      measurement_label: getVolumeMeasurementLabel(product.measurement),
    },
    quantity,
    hex_color_id,
    color_name_client: color_name_client ?? null,
    unitary_frozen_price: unitaryFrozenPrice,
    extra_price_rate: env.customColorExtraRate,
    extra_price: extraPrice,
    items_subtotal: totals.items_subtotal,
    subtotal: totals.subtotal,
    tax_rate: totals.tax_rate,
    taxes: totals.taxes,
    total: totals.total,
    bases: bases.map((base) => {
      const baseProduct = baseMap.get(base.product_id);
      return {
        product_id: base.product_id,
        name: baseProduct.name,
        type: baseProduct.type,
        measurement: baseProduct.measurement,
        measurement_label: getVolumeMeasurementLabel(baseProduct.measurement),
        percent: base.percent,
      };
    }),
  };
};

export const listRecipes = async (user, query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};
  if (user.role === 'cliente') {
    if (!user.customer?.id) {
      return buildPaginatedResponse([], 0, { page, limit });
    }
    where.sale_detail = {
      sale: { customer_id: user.customer.id },
    };
  }

  if (query.hex_color_id) {
    where.hex_color_id = query.hex_color_id;
  }

  if (query.sale_id !== undefined) {
    where.sale_detail = {
      ...(where.sale_detail ?? {}),
      sale_id: query.sale_id,
    };
  }

  if (query.base_product_id !== undefined) {
    where.recipe_detail = {
      some: { product_id: query.base_product_id },
    };
  }

  if (query.search) {
    where.OR = [
      { hex_color_id: { contains: query.search, mode: 'insensitive' } },
      { color_name_client: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.prepared_recipe.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      include: RECIPE_INCLUDE,
    }),
    prisma.prepared_recipe.count({ where }),
  ]);

  return buildPaginatedResponse(items.map(formatRecipe), total, { page, limit });
};

export const getRecipeById = async (user, id) => {
  const recipe = await prisma.prepared_recipe.findUnique({
    where: { id },
    include: RECIPE_INCLUDE,
  });

  if (!recipe) {
    throw new AppError(`Prepared recipe with id ${id} not found`, 404);
  }

  if (
    user.role === 'cliente' &&
    recipe.sale_detail?.sale?.customer_id !== user.customer?.id
  ) {
    throw new AppError('You do not have permission to view this recipe', 403);
  }

  return formatRecipe(recipe);
};

export const createRecipe = async ({
  sale_detail_id,
  hex_color_id,
  color_name_client,
  bases,
}) => {
  return prisma.$transaction(async (tx) => {
    const saleDetail = await tx.sale_detail.findUnique({
      where: { id: sale_detail_id },
      include: {
        product: { select: { id: true, name: true, type: true } },
        sale: { select: { id: true, status: true } },
        prepared_recipe: { select: { id: true } },
      },
    });

    if (!saleDetail) {
      throw new AppError(`Sale detail with id ${sale_detail_id} not found`, 404);
    }

    if (saleDetail.sale.status === 'completed') {
      throw new AppError(
        `Cannot attach a recipe to sale ${saleDetail.sale.id} because it is already completed`,
        409
      );
    }

    if (saleDetail.prepared_recipe) {
      throw new AppError(
        `Sale detail ${sale_detail_id} already has a prepared recipe`,
        409
      );
    }

    if (saleDetail.product.type === 'tool') {
      throw new AppError(
        `Cannot attach a custom paint recipe to tool product '${saleDetail.product.name}'`,
        400
      );
    }

    await validateRecipeBases(tx, bases);

    const now = new Date();
    const extraPrice = calculateLineExtraPrice({
      quantity: saleDetail.quantity,
      unitaryFrozenPrice: saleDetail.unitary_frozen_price,
    });

    const createdRecipe = await tx.prepared_recipe.create({
      data: {
        sale_detail_id,
        hex_color_id,
        color_name_client: color_name_client ?? null,
        extra_price: extraPrice,
        created_at: now,
      },
    });

    await tx.recipe_detail.createMany({
      data: bases.map((base) => ({
        prepared_recipe_id: createdRecipe.id,
        product_id: base.product_id,
        percent: base.percent,
        created_at: now,
      })),
    });

    await recalculateSaleTotalsTx(tx, saleDetail.sale_id, now);

    const fullRecipe = await tx.prepared_recipe.findUnique({
      where: { id: createdRecipe.id },
      include: RECIPE_INCLUDE,
    });

    return formatRecipe(fullRecipe);
  });
};

export const updateRecipe = async (id, data) => {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.prepared_recipe.findUnique({
      where: { id },
      include: {
        sale_detail: {
          include: {
            sale: { select: { id: true, status: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new AppError(`Prepared recipe with id ${id} not found`, 404);
    }

    if (existing.sale_detail.sale.status === 'completed') {
      throw new AppError(
        `Cannot modify recipe ${id} because sale ${existing.sale_detail.sale.id} is already completed`,
        409
      );
    }

    if (data.bases !== undefined) {
      await validateRecipeBases(tx, data.bases);
    }

    const now = new Date();
    const extraPrice = calculateLineExtraPrice({
      quantity: existing.sale_detail.quantity,
      unitaryFrozenPrice: existing.sale_detail.unitary_frozen_price,
    });

    const updateData = {
      extra_price: extraPrice,
      updated_at: now,
    };
    if (data.hex_color_id !== undefined) updateData.hex_color_id = data.hex_color_id;
    if (data.color_name_client !== undefined) {
      updateData.color_name_client = data.color_name_client;
    }

    await tx.prepared_recipe.update({
      where: { id },
      data: updateData,
    });

    if (data.bases !== undefined) {
      await tx.recipe_detail.deleteMany({
        where: { prepared_recipe_id: id },
      });
      await tx.recipe_detail.createMany({
        data: data.bases.map((base) => ({
          prepared_recipe_id: id,
          product_id: base.product_id,
          percent: base.percent,
          created_at: now,
        })),
      });
    }

    await recalculateSaleTotalsTx(tx, existing.sale_detail.sale_id, now);

    const updated = await tx.prepared_recipe.findUnique({
      where: { id },
      include: RECIPE_INCLUDE,
    });

    return formatRecipe(updated);
  });
};

export const deleteRecipe = async (id) => {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.prepared_recipe.findUnique({
      where: { id },
      include: {
        sale_detail: {
          include: {
            sale: { select: { id: true, status: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new AppError(`Prepared recipe with id ${id} not found`, 404);
    }

    if (existing.sale_detail.sale.status === 'completed') {
      throw new AppError(
        `Cannot delete recipe ${id} because sale ${existing.sale_detail.sale.id} is already completed`,
        409
      );
    }

    const now = new Date();
    await tx.recipe_detail.deleteMany({
      where: { prepared_recipe_id: id },
    });

    await tx.prepared_recipe.delete({
      where: { id },
    });

    await recalculateSaleTotalsTx(tx, existing.sale_detail.sale_id, now);
  });
};
