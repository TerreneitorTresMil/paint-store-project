import prisma from '../config/prisma.js';
import { roundCurrency } from '../utils/inventory.utils.js';

export const getDashboardSummary = async (
  user,
  { low_stock_threshold = 5 } = {}
) => {
  if (user.role === 'cliente') {
    const customerId = user.customer?.id ?? null;

    const [cart, salesGroups, totalSpentAgg, recentSales] = await Promise.all([
      prisma.cart.findUnique({
        where: { user_id: user.id },
        include: {
          cart_item: { select: { quantity: true } },
        },
      }),
      customerId
        ? prisma.sale.groupBy({
            by: ['status'],
            where: { customer_id: customerId },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      customerId
        ? prisma.sale.aggregate({
            where: { customer_id: customerId },
            _sum: { total: true },
          })
        : Promise.resolve({ _sum: { total: 0 } }),
      customerId
        ? prisma.sale.findMany({
            where: { customer_id: customerId },
            orderBy: [{ date_time: 'desc' }, { id: 'desc' }],
            take: 5,
            select: {
              id: true,
              date_time: true,
              status: true,
              subtotal: true,
              taxes: true,
              total: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const statusCounts = { processing: 0, completed: 0 };
    for (const row of salesGroups) {
      if (row.status) {
        statusCounts[row.status] = row._count._all;
      }
    }

    const cartQuantity = (cart?.cart_item ?? []).reduce(
      (sum, item) => sum + item.quantity,
      0
    );

    return {
      scope: 'cliente',
      cart: {
        items_count: cart?.cart_item?.length ?? 0,
        total_quantity: cartQuantity,
      },
      sales: {
        total_orders: statusCounts.processing + statusCounts.completed,
        processing_orders: statusCounts.processing,
        completed_orders: statusCounts.completed,
        total_spent: roundCurrency(totalSpentAgg._sum.total ?? 0),
        recent: recentSales,
      },
    };
  }

  const [
    totalProducts,
    outOfStockProducts,
    lowStockProducts,
    salesGroups,
    revenueAgg,
    completedRevenueAgg,
    purchasesAgg,
    recentSales,
  ] = await Promise.all([
    prisma.product.count(),
    prisma.product.count({
      where: {
        OR: [{ sale_stock: null }, { sale_stock: { lte: 0 } }],
      },
    }),
    prisma.product.findMany({
      where: {
        OR: [{ sale_stock: null }, { sale_stock: { lte: low_stock_threshold } }],
      },
      orderBy: [{ sale_stock: 'asc' }, { id: 'asc' }],
      take: 10,
      select: {
        id: true,
        name: true,
        bar_code: true,
        type: true,
        sale_stock: true,
        current_selling_price: true,
      },
    }),
    prisma.sale.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.sale.aggregate({
      _sum: { total: true },
    }),
    prisma.sale.aggregate({
      where: { status: 'completed' },
      _sum: { total: true },
    }),
    prisma.inventory_purchase.aggregate({
      _count: { _all: true },
      _sum: { total: true },
    }),
    prisma.sale.findMany({
      orderBy: [{ date_time: 'desc' }, { id: 'desc' }],
      take: 5,
      select: {
        id: true,
        date_time: true,
        status: true,
        total: true,
        customer: {
          select: {
            id: true,
            RIF: true,
            id_card: true,
          },
        },
      },
    }),
  ]);

  const statusCounts = { processing: 0, completed: 0 };
  for (const row of salesGroups) {
    if (row.status) {
      statusCounts[row.status] = row._count._all;
    }
  }

  return {
    scope: 'staff',
    catalog: {
      total_products: totalProducts,
      out_of_stock_products: outOfStockProducts,
      low_stock_threshold,
      low_stock_products: lowStockProducts.map((p) => ({
        ...p,
        sale_stock: p.sale_stock ?? 0,
      })),
    },
    sales: {
      total_orders: statusCounts.processing + statusCounts.completed,
      processing_orders: statusCounts.processing,
      completed_orders: statusCounts.completed,
      total_revenue: roundCurrency(revenueAgg._sum.total ?? 0),
      completed_revenue: roundCurrency(completedRevenueAgg._sum.total ?? 0),
      recent: recentSales,
    },
    inventory_purchases: {
      total_purchases: purchasesAgg._count._all,
      total_spend: roundCurrency(purchasesAgg._sum.total ?? 0),
    },
  };
};
