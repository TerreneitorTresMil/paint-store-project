import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';

const CUSTOMER_INCLUDE = {
  users: {
    select: {
      id: true,
      first_name: true,
      last_name: true,
      email: true,
      user_status: true,
    },
  },
  _count: {
    select: {
      sale: true,
    },
  },
};

export const createCustomer = async (data) => {
  const now = new Date();
  return prisma.customer.create({
    data: {
      user_id: null,
      RIF: data.RIF,
      id_card: data.id_card,
      address: data.address,
      created_at: now,
    },
    include: CUSTOMER_INCLUDE,
  });
};

export const listCustomers = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};
  if (query.has_account === true) {
    where.user_id = { not: null };
  } else if (query.has_account === false) {
    where.user_id = null;
  }

  if (query.search) {
    where.OR = [
      { RIF: { contains: query.search, mode: 'insensitive' } },
      { id_card: { contains: query.search, mode: 'insensitive' } },
      { address: { contains: query.search, mode: 'insensitive' } },
      { users: { first_name: { contains: query.search, mode: 'insensitive' } } },
      { users: { last_name: { contains: query.search, mode: 'insensitive' } } },
      { users: { email: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      include: CUSTOMER_INCLUDE,
    }),
    prisma.customer.count({ where }),
  ]);

  return buildPaginatedResponse(items, total, { page, limit });
};

export const getCustomerById = async (id) => {
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: CUSTOMER_INCLUDE,
  });

  if (!customer) {
    throw new AppError(`Customer with id ${id} not found`, 404);
  }

  return customer;
};

export const updateCustomer = async (id, data) => {
  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(`Customer with id ${id} not found`, 404);
  }

  const updateData = { updated_at: new Date() };
  if (data.RIF !== undefined) updateData.RIF = data.RIF;
  if (data.id_card !== undefined) updateData.id_card = data.id_card;
  if (data.address !== undefined) updateData.address = data.address;

  return prisma.customer.update({
    where: { id },
    data: updateData,
    include: CUSTOMER_INCLUDE,
  });
};

export const deleteCustomer = async (id) => {
  const existing = await prisma.customer.findUnique({
    where: { id },
    include: {
      _count: {
        select: { sale: true },
      },
    },
  });

  if (!existing) {
    throw new AppError(`Customer with id ${id} not found`, 404);
  }

  if (existing.user_id !== null) {
    throw new AppError(
      'Cannot delete a customer linked to an active user account; update the user status instead',
      409
    );
  }

  if (existing._count.sale > 0) {
    throw new AppError(
      `Cannot delete customer ${id} because they have ${existing._count.sale} associated sale(s)`,
      409
    );
  }

  await prisma.customer.delete({ where: { id } });
};
