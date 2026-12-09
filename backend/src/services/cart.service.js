import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import {
  getVolumeMeasurementLabel,
  roundCurrency,
} from '../utils/inventory.utils.js';
import { calculateSaleTotals } from '../utils/sales.utils.js';

const CART_INCLUDE = {
  cart_item: {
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
          brand: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  },
};

export const getOrCreateCart = async (userId, db = prisma) => {
  const existing = await db.cart.findUnique({
    where: { user_id: userId },
  });

  if (existing) {
    return existing;
  }

  return db.cart.upsert({
    where: { user_id: userId },
    update: {},
    create: {
      user_id: userId,
      created_at: new Date(),
    },
  });
};

const formatCart = (cart) => {
  const items = cart.cart_item.map((item) => {
    const unitPrice = roundCurrency(item.product.current_selling_price);
    const lineSubtotal = roundCurrency(unitPrice * item.quantity);

    return {
      id: item.id,
      cart_id: item.cart_id,
      product_id: item.product_id,
      quantity: item.quantity,
      line_subtotal: lineSubtotal,
      created_at: item.created_at,
      updated_at: item.updated_at,
      product: {
        ...item.product,
        sale_stock: item.product.sale_stock ?? 0,
        measurement_label: getVolumeMeasurementLabel(item.product.measurement),
      },
    };
  });

  const totals = calculateSaleTotals(
    items.map((item) => ({
      quantity: item.quantity,
      unitary_frozen_price: item.product.current_selling_price,
      extra_price: 0,
    }))
  );

  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    id: cart.id,
    user_id: cart.user_id,
    created_at: cart.created_at,
    updated_at: cart.updated_at,
    items_count: items.length,
    total_quantity: totalQuantity,
    estimated_subtotal: totals.subtotal,
    tax_rate: totals.tax_rate,
    estimated_taxes: totals.taxes,
    estimated_total: totals.total,
    items,
  };
};

const loadFormattedCart = async (cartId, db = prisma) => {
  const cart = await db.cart.findUnique({
    where: { id: cartId },
    include: CART_INCLUDE,
  });
  return formatCart(cart);
};

export const getMyCart = async (userId) => {
  const cart = await getOrCreateCart(userId);
  return loadFormattedCart(cart.id);
};

export const addCartItem = async (userId, { product_id, quantity, merge = true }) => {
  return prisma.$transaction(async (tx) => {
    const cart = await getOrCreateCart(userId, tx);

    const product = await tx.product.findUnique({
      where: { id: product_id },
      select: { id: true, name: true, sale_stock: true },
    });

    if (!product) {
      throw new AppError(`Product with id ${product_id} not found`, 404);
    }

    const availableStock = product.sale_stock ?? 0;
    const existingItems = await tx.cart_item.findMany({
      where: { cart_id: cart.id, product_id },
      orderBy: { id: 'asc' },
    });

    const currentTotalInCart = existingItems.reduce((sum, row) => sum + row.quantity, 0);
    const requestedTotalInCart = currentTotalInCart + quantity;

    if (requestedTotalInCart > availableStock) {
      throw new AppError(
        `Insufficient stock for '${product.name}': requested total ${requestedTotalInCart}, available ${availableStock}`,
        409
      );
    }

    const now = new Date();
    if (merge && existingItems.length > 0) {
      const targetItem = existingItems[0];
      await tx.cart_item.update({
        where: { id: targetItem.id },
        data: {
          quantity: targetItem.quantity + quantity,
          updated_at: now,
        },
      });
    } else {
      await tx.cart_item.create({
        data: {
          cart_id: cart.id,
          product_id,
          quantity,
          created_at: now,
        },
      });
    }

    await tx.cart.update({
      where: { id: cart.id },
      data: { updated_at: now },
    });

    return loadFormattedCart(cart.id, tx);
  });
};

export const updateCartItemQuantity = async (userId, itemId, { quantity }) => {
  return prisma.$transaction(async (tx) => {
    const cart = await getOrCreateCart(userId, tx);

    const item = await tx.cart_item.findFirst({
      where: { id: itemId, cart_id: cart.id },
      include: {
        product: {
          select: { id: true, name: true, sale_stock: true },
        },
      },
    });

    if (!item) {
      throw new AppError(`Cart item with id ${itemId} not found in your cart`, 404);
    }

    const otherLines = await tx.cart_item.aggregate({
      where: {
        cart_id: cart.id,
        product_id: item.product_id,
        id: { not: item.id },
      },
      _sum: { quantity: true },
    });

    const totalForProduct = (otherLines._sum.quantity ?? 0) + quantity;
    const availableStock = item.product.sale_stock ?? 0;

    if (totalForProduct > availableStock) {
      throw new AppError(
        `Insufficient stock for '${item.product.name}': requested total ${totalForProduct}, available ${availableStock}`,
        409
      );
    }

    const now = new Date();
    await tx.cart_item.update({
      where: { id: item.id },
      data: {
        quantity,
        updated_at: now,
      },
    });

    await tx.cart.update({
      where: { id: cart.id },
      data: { updated_at: now },
    });

    return loadFormattedCart(cart.id, tx);
  });
};

export const removeCartItem = async (userId, itemId) => {
  return prisma.$transaction(async (tx) => {
    const cart = await getOrCreateCart(userId, tx);

    const item = await tx.cart_item.findFirst({
      where: { id: itemId, cart_id: cart.id },
      select: { id: true },
    });

    if (!item) {
      throw new AppError(`Cart item with id ${itemId} not found in your cart`, 404);
    }

    await tx.cart_item.delete({
      where: { id: item.id },
    });

    await tx.cart.update({
      where: { id: cart.id },
      data: { updated_at: new Date() },
    });

    return loadFormattedCart(cart.id, tx);
  });
};

export const clearMyCart = async (userId) => {
  return prisma.$transaction(async (tx) => {
    const cart = await getOrCreateCart(userId, tx);

    await tx.cart_item.deleteMany({
      where: { cart_id: cart.id },
    });

    await tx.cart.update({
      where: { id: cart.id },
      data: { updated_at: new Date() },
    });

    return loadFormattedCart(cart.id, tx);
  });
};
