import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';

export const createDistributor = async (data) => {
  const now = new Date();

  return prisma.distributor.create({
    data: {
      name: data.name,
      RIF: data.RIF,
      phone_number: data.phone_number ?? null,
      email: data.email ?? null,
      address: data.address,
      created_at: now,
    },
    include: {
      _count: {
        select: { inventory_purchase: true },
      },
    },
  });
};

export const listDistributors = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = query.search
    ? {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { RIF: { contains: query.search, mode: 'insensitive' } },
          { email: { contains: query.search, mode: 'insensitive' } },
        ],
      }
    : {};

  const [items, total] = await Promise.all([
    prisma.distributor.findMany({
      where,
      skip,
      take: limit,
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { inventory_purchase: true },
        },
      },
    }),
    prisma.distributor.count({ where }),
  ]);

  return buildPaginatedResponse(items, total, { page, limit });
};

export const getDistributorById = async (id) => {
  const distributor = await prisma.distributor.findUnique({
    where: { id },
    include: {
      _count: {
        select: { inventory_purchase: true },
      },
    },
  });

  if (!distributor) {
    throw new AppError(`Distributor with id ${id} not found`, 404);
  }

  return distributor;
};

export const updateDistributor = async (id, data) => {
  const existing = await prisma.distributor.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(`Distributor with id ${id} not found`, 404);
  }

  const updateData = { updated_at: new Date() };
  if (data.name !== undefined) updateData.name = data.name;
  if (data.RIF !== undefined) updateData.RIF = data.RIF;
  if (data.phone_number !== undefined) updateData.phone_number = data.phone_number;
  if (data.email !== undefined) updateData.email = data.email;
  if (data.address !== undefined) updateData.address = data.address;

  return prisma.distributor.update({
    where: { id },
    data: updateData,
    include: {
      _count: {
        select: { inventory_purchase: true },
      },
    },
  });
};

export const deleteDistributor = async (id) => {
  const existing = await prisma.distributor.findUnique({
    where: { id },
    include: {
      _count: {
        select: { inventory_purchase: true },
      },
    },
  });

  if (!existing) {
    throw new AppError(`Distributor with id ${id} not found`, 404);
  }

  if (existing._count.inventory_purchase > 0) {
    throw new AppError(
      `Cannot delete distributor '${existing.name}' because ${existing._count.inventory_purchase} inventory purchase(s) reference it`,
      409
    );
  }

  await prisma.distributor.delete({ where: { id } });
};
