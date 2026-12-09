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
  deductProductAndBatchesFIFO,
  restoreProductAndBatches,
  validateRecipeBases,
} from '../utils/sales.utils.js';
import { getOrCreateCart } from './cart.service.js';

const SALE_DETAIL_INCLUDE = {
  customer: {
    select: {
      id: true,
      user_id: true,
      RIF: true,
      id_card: true,
      address: true,
      users: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
        },
      },
    },
  },
  employee: {
    select: {
      id: true,
      user_id: true,
      id_card: true,
      position: true,
      users: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
        },
      },
    },
  },
  sale_detail: {
    orderBy: { id: 'asc' },
    include: {
      product: {
        select: {
          id: true,
          bar_code: true,
          name: true,
          type: true,
          measurement: true,
          brand: {
            select: { id: true, name: true },
          },
        },
      },
      prepared_recipe: {
        include: {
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
                },
              },
            },
          },
        },
      },
    },
  },
};

export const formatSale = (sale) => {
  const details = (sale.sale_detail ?? []).map((detail) => {
    const lineItemsSubtotal = roundCurrency(
      detail.quantity * detail.unitary_frozen_price
    );
    const extraPrice = roundCurrency(detail.prepared_recipe?.extra_price ?? 0);

    return {
      ...detail,
      line_base_subtotal: lineItemsSubtotal,
      extra_price: extraPrice,
      line_total: roundCurrency(lineItemsSubtotal + extraPrice),
      product: detail.product
        ? {
            ...detail.product,
            measurement_label: getVolumeMeasurementLabel(detail.product.measurement),
          }
        : null,
      prepared_recipe: detail.prepared_recipe
        ? {
            ...detail.prepared_recipe,
            recipe_detail: detail.prepared_recipe.recipe_detail.map((rd) => ({
              ...rd,
              product: rd.product
                ? {
                    ...rd.product,
                    measurement_label: getVolumeMeasurementLabel(rd.product.measurement),
                  }
                : null,
            })),
          }
        : null,
    };
  });

  const itemsSubtotal = roundCurrency(
    details.reduce((acc, d) => acc + d.line_base_subtotal, 0)
  );
  const extraPriceTotal = roundCurrency(
    details.reduce((acc, d) => acc + d.extra_price, 0)
  );

  return {
    id: sale.id,
    customer_id: sale.customer_id,
    employee_id: sale.employee_id,
    date_time: sale.date_time,
    status: sale.status,
    items_subtotal: itemsSubtotal,
    extra_price_total: extraPriceTotal,
    subtotal: roundCurrency(sale.subtotal),
    tax_rate: env.taxRate,
    taxes: roundCurrency(sale.taxes),
    total: roundCurrency(sale.total),
    created_at: sale.created_at,
    updated_at: sale.updated_at,
    customer: sale.customer,
    employee: sale.employee,
    sale_detail: details,
  };
};

const resolveEmployeeId = async (tx, userId) => {
  const employee = await tx.employee.findFirst({
    where: { user_id: userId },
    orderBy: { id: 'asc' },
    select: { id: true },
  });

  if (!employee) {
    throw new AppError(
      'Authenticated staff user does not have an associated employee profile',
      400
    );
  }

  return employee.id;
};

const resolveCustomerForSale = async (tx, user, requestedCustomerId) => {
  if (user.role === 'cliente') {
    const customer = await tx.customer.findUnique({
      where: { user_id: user.id },
      select: { id: true },
    });

    if (!customer) {
      throw new AppError(
        'Authenticated customer user does not have an associated customer profile',
        404
      );
    }

    if (requestedCustomerId !== undefined && requestedCustomerId !== customer.id) {
      throw new AppError(
        'Customers can only create sales for their own customer profile',
        403
      );
    }

    return { customerId: customer.id, employeeId: null };
  }

  if (requestedCustomerId === undefined) {
    throw new AppError(
      'customer_id is required when an employee manages the purchase',
      400
    );
  }

  const customer = await tx.customer.findUnique({
    where: { id: requestedCustomerId },
    select: { id: true },
  });

  if (!customer) {
    throw new AppError(`Customer with id ${requestedCustomerId} not found`, 404);
  }

  const employeeId = await resolveEmployeeId(tx, user.id);
  return { customerId: customer.id, employeeId };
};

const executeSaleCreation = async (
  tx,
  { customerId, employeeId, dateTime, status, lineInputs }
) => {
  const now = new Date();
  const qtyByProduct = new Map();

  for (const item of lineInputs) {
    qtyByProduct.set(
      item.product_id,
      (qtyByProduct.get(item.product_id) ?? 0) + item.quantity
    );
  }

  const productMap = new Map();
  for (const [productId, totalQty] of qtyByProduct.entries()) {
    const product = await deductProductAndBatchesFIFO(tx, productId, totalQty, now);
    productMap.set(productId, product);
  }

  const preparedLines = [];
  for (const item of lineInputs) {
    const product = productMap.get(item.product_id);
    const unitaryFrozenPrice = roundCurrency(product.current_selling_price);
    let extraPrice = 0;

    if (item.prepared_recipe) {
      if (product.type === 'tool') {
        throw new AppError(
          `Cannot attach a custom paint recipe to tool product '${product.name}'`,
          400
        );
      }

      await validateRecipeBases(tx, item.prepared_recipe.bases);
      extraPrice = calculateLineExtraPrice({
        quantity: item.quantity,
        unitaryFrozenPrice,
      });
    }

    preparedLines.push({
      product_id: item.product_id,
      quantity: item.quantity,
      unitary_frozen_price: unitaryFrozenPrice,
      extra_price: extraPrice,
      prepared_recipe: item.prepared_recipe ?? null,
    });
  }

  const totals = calculateSaleTotals(preparedLines);

  const createdSale = await tx.sale.create({
    data: {
      customer_id: customerId,
      employee_id: employeeId,
      date_time: dateTime ?? now,
      status,
      subtotal: totals.subtotal,
      taxes: totals.taxes,
      total: totals.total,
      created_at: now,
    },
  });

  for (const line of preparedLines) {
    const createdDetail = await tx.sale_detail.create({
      data: {
        sale_id: createdSale.id,
        product_id: line.product_id,
        quantity: line.quantity,
        unitary_frozen_price: line.unitary_frozen_price,
        created_at: now,
      },
    });

    if (line.prepared_recipe) {
      const createdRecipe = await tx.prepared_recipe.create({
        data: {
          sale_detail_id: createdDetail.id,
          hex_color_id: line.prepared_recipe.hex_color_id,
          color_name_client: line.prepared_recipe.color_name_client ?? null,
          extra_price: line.extra_price,
          created_at: now,
        },
      });

      await tx.recipe_detail.createMany({
        data: line.prepared_recipe.bases.map((base) => ({
          prepared_recipe_id: createdRecipe.id,
          product_id: base.product_id,
          percent: base.percent,
          created_at: now,
        })),
      });
    }
  }

  const fullSale = await tx.sale.findUnique({
    where: { id: createdSale.id },
    include: SALE_DETAIL_INCLUDE,
  });

  return {
    sale: formatSale(fullSale),
    affectedProductIds: Array.from(qtyByProduct.keys()),
  };
};

export const checkoutFromCart = async (user, payload) => {
  return prisma.$transaction(async (tx) => {
    if (user.role === 'cliente' && payload.status === 'completed') {
      throw new AppError(
        'Customers cannot directly mark an order as completed at checkout',
        403
      );
    }

    const cart = await getOrCreateCart(user.id, tx);
    const cartItems = await tx.cart_item.findMany({
      where: { cart_id: cart.id },
      orderBy: { id: 'asc' },
    });

    if (cartItems.length === 0) {
      throw new AppError('Cannot checkout an empty cart', 400);
    }

    const cartItemIds = new Set(cartItems.map((item) => item.id));
    const recipeByCartItemId = new Map();

    for (const recipe of payload.custom_recipes ?? []) {
      if (recipeByCartItemId.has(recipe.cart_item_id)) {
        throw new AppError(
          `Duplicate custom_recipes entry for cart_item_id ${recipe.cart_item_id}`,
          400
        );
      }
      if (!cartItemIds.has(recipe.cart_item_id)) {
        throw new AppError(
          `cart_item_id ${recipe.cart_item_id} does not exist in your current cart`,
          400
        );
      }
      recipeByCartItemId.set(recipe.cart_item_id, {
        hex_color_id: recipe.hex_color_id,
        color_name_client: recipe.color_name_client ?? null,
        bases: recipe.bases,
      });
    }

    const { customerId, employeeId } = await resolveCustomerForSale(
      tx,
      user,
      payload.customer_id
    );

    const status =
      user.role === 'cliente' ? 'processing' : payload.status ?? 'processing';

    const result = await executeSaleCreation(tx, {
      customerId,
      employeeId,
      dateTime: payload.date_time,
      status,
      lineInputs: cartItems.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        prepared_recipe: recipeByCartItemId.get(item.id) ?? null,
      })),
    });

    await tx.cart_item.deleteMany({
      where: { cart_id: cart.id },
    });

    await tx.cart.update({
      where: { id: cart.id },
      data: { updated_at: new Date() },
    });

    return result;
  });
};

export const createDirectSale = async (user, payload) => {
  return prisma.$transaction(async (tx) => {
    const { customerId, employeeId } = await resolveCustomerForSale(
      tx,
      user,
      payload.customer_id
    );

    return executeSaleCreation(tx, {
      customerId,
      employeeId,
      dateTime: payload.date_time,
      status: payload.status ?? 'processing',
      lineInputs: payload.items.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        prepared_recipe: item.prepared_recipe ?? null,
      })),
    });
  });
};

export const listSales = async (user, query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};

  if (user.role === 'cliente') {
    if (!user.customer?.id) {
      return buildPaginatedResponse([], 0, { page, limit });
    }
    where.customer_id = user.customer.id;
  } else {
    if (query.customer_id !== undefined) {
      where.customer_id = query.customer_id;
    }
    if (query.employee_id !== undefined) {
      where.employee_id = query.employee_id;
    }
  }

  if (query.status !== undefined) {
    where.status = query.status;
  }

  if (query.from_date || query.to_date) {
    where.date_time = {
      ...(query.from_date ? { gte: query.from_date } : {}),
      ...(query.to_date ? { lte: query.to_date } : {}),
    };
  }

  if (query.search) {
    const numericSearch = Number(query.search);
    where.OR = [
      ...(Number.isInteger(numericSearch) && numericSearch > 0
        ? [{ id: numericSearch }]
        : []),
      { customer: { RIF: { contains: query.search, mode: 'insensitive' } } },
      { customer: { id_card: { contains: query.search, mode: 'insensitive' } } },
      {
        customer: {
          users: { first_name: { contains: query.search, mode: 'insensitive' } },
        },
      },
      {
        customer: {
          users: { last_name: { contains: query.search, mode: 'insensitive' } },
        },
      },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.sale.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ date_time: 'desc' }, { id: 'desc' }],
      include: {
        customer: SALE_DETAIL_INCLUDE.customer,
        employee: SALE_DETAIL_INCLUDE.employee,
        _count: {
          select: { sale_detail: true },
        },
      },
    }),
    prisma.sale.count({ where }),
  ]);

  return buildPaginatedResponse(items, total, { page, limit });
};

export const getSaleById = async (user, id) => {
  const sale = await prisma.sale.findUnique({
    where: { id },
    include: SALE_DETAIL_INCLUDE,
  });

  if (!sale) {
    throw new AppError(`Sale with id ${id} not found`, 404);
  }

  if (user.role === 'cliente' && sale.customer_id !== user.customer?.id) {
    throw new AppError('You do not have permission to view this sale', 403);
  }

  return formatSale(sale);
};

export const getSaleInvoice = async (user, id) => {
  const sale = await getSaleById(user, id);

  const customerName = sale.customer?.users
    ? `${sale.customer.users.first_name} ${sale.customer.users.last_name}`
    : null;
  const employeeName = sale.employee?.users
    ? `${sale.employee.users.first_name} ${sale.employee.users.last_name}`
    : null;

  return {
    invoice_number: `INV-${String(sale.id).padStart(6, '0')}`,
    sale_id: sale.id,
    issued_at: sale.date_time,
    status: sale.status,
    customer: {
      id: sale.customer.id,
      name: customerName,
      email: sale.customer.users?.email ?? null,
      RIF: sale.customer.RIF,
      id_card: sale.customer.id_card,
      address: sale.customer.address,
    },
    served_by: sale.employee
      ? {
          employee_id: sale.employee.id,
          name: employeeName,
          position: sale.employee.position,
        }
      : null,
    items: sale.sale_detail.map((detail) => ({
      sale_detail_id: detail.id,
      product_id: detail.product_id,
      bar_code: detail.product?.bar_code ?? null,
      product_name: detail.product?.name ?? null,
      type: detail.product?.type ?? null,
      measurement: detail.product?.measurement ?? null,
      measurement_label: detail.product?.measurement_label ?? null,
      quantity: detail.quantity,
      unitary_frozen_price: detail.unitary_frozen_price,
      line_base_subtotal: detail.line_base_subtotal,
      extra_price: detail.extra_price,
      line_total: detail.line_total,
      custom_recipe: detail.prepared_recipe
        ? {
            id: detail.prepared_recipe.id,
            hex_color_id: detail.prepared_recipe.hex_color_id,
            color_name_client: detail.prepared_recipe.color_name_client,
            extra_price: detail.prepared_recipe.extra_price,
            bases: detail.prepared_recipe.recipe_detail.map((rd) => ({
              product_id: rd.product_id,
              product_name: rd.product?.name ?? null,
              percent: rd.percent,
            })),
          }
        : null,
    })),
    summary: {
      items_subtotal: sale.items_subtotal,
      extra_price_total: sale.extra_price_total,
      subtotal: sale.subtotal,
      tax_rate: sale.tax_rate,
      taxes: sale.taxes,
      total: sale.total,
    },
  };
};

export const updateSaleStatus = async (id, { status }) => {
  const existing = await prisma.sale.findUnique({
    where: { id },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new AppError(`Sale with id ${id} not found`, 404);
  }

  if (existing.status === 'completed' && status === 'processing') {
    throw new AppError(
      'Cannot revert a completed sale back to processing',
      409
    );
  }

  const updated = await prisma.sale.update({
    where: { id },
    data: {
      status,
      updated_at: new Date(),
    },
    include: SALE_DETAIL_INCLUDE,
  });

  return formatSale(updated);
};

export const cancelAndDeleteSale = async (id) => {
  return prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({
      where: { id },
      include: {
        sale_detail: {
          include: {
            prepared_recipe: {
              select: { id: true },
            },
          },
        },
      },
    });

    if (!sale) {
      throw new AppError(`Sale with id ${id} not found`, 404);
    }

    if (sale.status === 'completed') {
      throw new AppError(
        `Cannot cancel or delete sale ${id} because it is already completed`,
        409
      );
    }

    const now = new Date();
    const affectedProductIds = Array.from(
      new Set(sale.sale_detail.map((d) => d.product_id))
    );

    await restoreProductAndBatches(tx, sale.sale_detail, now);

    const recipeIds = sale.sale_detail
      .map((d) => d.prepared_recipe?.id)
      .filter(Boolean);

    if (recipeIds.length > 0) {
      await tx.recipe_detail.deleteMany({
        where: { prepared_recipe_id: { in: recipeIds } },
      });
      await tx.prepared_recipe.deleteMany({
        where: { id: { in: recipeIds } },
      });
    }

    await tx.sale_detail.deleteMany({
      where: { sale_id: id },
    });

    await tx.sale.delete({
      where: { id },
    });

    return { affectedProductIds };
  });
};
