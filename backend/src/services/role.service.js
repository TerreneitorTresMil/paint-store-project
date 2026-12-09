import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';

const ROLE_INCLUDE = {
  _count: {
    select: {
      users: true,
    },
  },
};

export const listRoles = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};
  if (query.rol_status !== undefined) {
    where.rol_status = query.rol_status;
  }

  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.rol.findMany({
      where,
      skip,
      take: limit,
      orderBy: { id: 'asc' },
      include: ROLE_INCLUDE,
    }),
    prisma.rol.count({ where }),
  ]);

  return buildPaginatedResponse(items, total, { page, limit });
};

export const getRoleById = async (id) => {
  const role = await prisma.rol.findUnique({
    where: { id },
    include: ROLE_INCLUDE,
  });

  if (!role) {
    throw new AppError(`Role with id ${id} not found`, 404);
  }

  return role;
};

export const updateRole = async (id, data) => {
  const existing = await prisma.rol.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new AppError(`Role with id ${id} not found`, 404);
  }

  if (
    existing.name.toLowerCase() === 'administrador' &&
    data.rol_status !== undefined &&
    data.rol_status !== 'active'
  ) {
    throw new AppError("The 'administrador' role must always remain active", 400);
  }

  const updateData = { updated_at: new Date() };
  if (data.description !== undefined) updateData.description = data.description;
  if (data.rol_status !== undefined) updateData.rol_status = data.rol_status;

  const updated = await prisma.rol.update({
    where: { id },
    data: updateData,
    include: ROLE_INCLUDE,
  });

  return {
    role: updated,
    statusChanged: data.rol_status !== undefined && data.rol_status !== existing.rol_status,
  };
};
