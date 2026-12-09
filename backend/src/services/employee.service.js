import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';

const EMPLOYEE_INCLUDE = {
  users: {
    select: {
      id: true,
      first_name: true,
      last_name: true,
      email: true,
      user_status: true,
      rol: {
        select: {
          id: true,
          name: true,
          rol_status: true,
        },
      },
    },
  },
  _count: {
    select: {
      sale: true,
    },
  },
};

const POSITION_TO_ROLE = {
  administrator: 'administrador',
  seller: 'vendedor',
};

export const listEmployees = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};
  if (query.position !== undefined) {
    where.position = query.position;
  }

  if (query.search) {
    where.OR = [
      { id_card: { contains: query.search, mode: 'insensitive' } },
      { address: { contains: query.search, mode: 'insensitive' } },
      { users: { first_name: { contains: query.search, mode: 'insensitive' } } },
      { users: { last_name: { contains: query.search, mode: 'insensitive' } } },
      { users: { email: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.employee.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      include: EMPLOYEE_INCLUDE,
    }),
    prisma.employee.count({ where }),
  ]);

  return buildPaginatedResponse(items, total, { page, limit });
};

export const getEmployeeById = async (id) => {
  const employee = await prisma.employee.findUnique({
    where: { id },
    include: EMPLOYEE_INCLUDE,
  });

  if (!employee) {
    throw new AppError(`Employee with id ${id} not found`, 404);
  }

  return employee;
};

export const updateEmployee = async (id, data) => {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.employee.findUnique({
      where: { id },
      select: { id: true, user_id: true, position: true },
    });

    if (!existing) {
      throw new AppError(`Employee with id ${id} not found`, 404);
    }

    const now = new Date();
    const updateData = { updated_at: now };
    if (data.id_card !== undefined) updateData.id_card = data.id_card;
    if (data.address !== undefined) updateData.address = data.address;
    if (data.position !== undefined) updateData.position = data.position;

    if (
      data.position !== undefined &&
      data.position !== existing.position &&
      existing.user_id !== null
    ) {
      const targetRoleName = POSITION_TO_ROLE[data.position];
      const targetRole = await tx.rol.findFirst({
        where: { name: targetRoleName, rol_status: 'active' },
        select: { id: true },
      });

      if (!targetRole) {
        throw new AppError(`Role '${targetRoleName}' is not active or available`, 400);
      }

      await tx.users.update({
        where: { id: existing.user_id },
        data: {
          rol_id: targetRole.id,
          updated_at: now,
        },
      });
    }

    const employee = await tx.employee.update({
      where: { id },
      data: updateData,
      include: EMPLOYEE_INCLUDE,
    });

    return {
      employee,
      affectedUserId: existing.user_id,
    };
  });
};
