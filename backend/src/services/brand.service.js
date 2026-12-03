import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';

export const createBrand = async ({ name }) => {
  const existing = await prisma.brand.findFirst({
    where: {
      name: {
        equals: name,
        mode: 'insensitive',
      },
    },
  });

  if (existing) {
    throw new AppError(`Brand '${name}' already exists`, 409);
  }

  return prisma.brand.create({
    data: {
      name,
      created_at: new Date(),
    },
    include: {
      _count: {
        select: { product: true },
      },
    },
  });
};

export const listBrands = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const where = query.search
    ? {
        name: {
          contains: query.search,
          mode: 'insensitive',
        },
      }
    : {};

  const include = query.include_product_count
    ? { _count: { select: { product: true } } }
    : undefined;

  const [items, total] = await Promise.all([
    prisma.brand.findMany({
      where,
      skip,
      take: limit,
      orderBy: { name: 'asc' },
      ...(include ? { include } : {}),
    }),
    prisma.brand.count({ where }),
  ]);

  return buildPaginatedResponse(items, total, { page, limit });
};

export const getBrandById = async (id) => {
  const brand = await prisma.brand.findUnique({
    where: { id },
    include: {
      _count: {
        select: { product: true },
      },
    },
  });

  if (!brand) {
    throw new AppError(`Brand with id ${id} not found`, 404);
  }

  return brand;
};

export const updateBrand = async (id, { name }) => {
  const existing = await prisma.brand.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(`Brand with id ${id} not found`, 404);
  }

  const duplicate = await prisma.brand.findFirst({
    where: {
      id: { not: id },
      name: {
        equals: name,
        mode: 'insensitive',
      },
    },
  });

  if (duplicate) {
    throw new AppError(`Brand '${name}' already exists`, 409);
  }

  return prisma.brand.update({
    where: { id },
    data: {
      name,
      updated_at: new Date(),
    },
    include: {
      _count: {
        select: { product: true },
      },
    },
  });
};

export const deleteBrand = async (id) => {
  const existing = await prisma.brand.findUnique({
    where: { id },
    include: {
      _count: {
        select: { product: true },
      },
    },
  });

  if (!existing) {
    throw new AppError(`Brand with id ${id} not found`, 404);
  }

  if (existing._count.product > 0) {
    throw new AppError(
      `Cannot delete brand '${existing.name}' because ${existing._count.product} product(s) reference it`,
      409
    );
  }

  await prisma.brand.delete({ where: { id } });
};
