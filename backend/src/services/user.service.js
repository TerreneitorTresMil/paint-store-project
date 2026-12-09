import prisma from '../config/prisma.js';
import { formatUser } from '../middlewares/auth.middleware.js';
import { AppError } from '../utils/appError.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';
import { comparePassword, hashPassword } from '../utils/password.js';

const USER_PUBLIC_SELECT = {
  id: true,
  first_name: true,
  last_name: true,
  email: true,
  recovery_email: true,
  user_status: true,
  rol_id: true,
  created_at: true,
  updated_at: true,
  rol: {
    select: {
      id: true,
      name: true,
      rol_status: true,
    },
  },
  customer: {
    select: {
      id: true,
      RIF: true,
      id_card: true,
      address: true,
    },
  },
  employee: {
    select: {
      id: true,
      id_card: true,
      address: true,
      position: true,
    },
  },
};

export const listUsers = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};
  if (query.user_status !== undefined) {
    where.user_status = query.user_status;
  }

  if (query.role) {
    where.rol = {
      name: { equals: query.role, mode: 'insensitive' },
    };
  }

  if (query.search) {
    where.OR = [
      { first_name: { contains: query.search, mode: 'insensitive' } },
      { last_name: { contains: query.search, mode: 'insensitive' } },
      { email: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.users.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      select: USER_PUBLIC_SELECT,
    }),
    prisma.users.count({ where }),
  ]);

  return buildPaginatedResponse(users.map(formatUser), total, { page, limit });
};

export const getUserById = async (id) => {
  const user = await prisma.users.findUnique({
    where: { id },
    select: USER_PUBLIC_SELECT,
  });

  if (!user) {
    throw new AppError(`User with id ${id} not found`, 404);
  }

  return formatUser(user);
};

export const updateUserStatus = async (adminUserId, targetUserId, { user_status }) => {
  const existing = await prisma.users.findUnique({
    where: { id: targetUserId },
    select: { id: true, user_status: true },
  });

  if (!existing) {
    throw new AppError(`User with id ${targetUserId} not found`, 404);
  }

  if (adminUserId === targetUserId && user_status !== 'active') {
    throw new AppError(
      'Administrators cannot deactivate, ban, or delete their own account',
      400
    );
  }

  const updated = await prisma.users.update({
    where: { id: targetUserId },
    data: {
      user_status,
      ...(user_status !== 'active' ? { token_version: { increment: 1 } } : {}),
      updated_at: new Date(),
    },
    select: USER_PUBLIC_SELECT,
  });

  return formatUser(updated);
};

export const changeMyPassword = async (
  userId,
  { current_password, new_password }
) => {
  const user = await prisma.users.findUnique({
    where: { id: userId },
    select: { id: true, password: true },
  });

  if (!user) {
    throw new AppError(`User with id ${userId} not found`, 404);
  }

  const matches = await comparePassword(current_password, user.password);
  if (!matches) {
    throw new AppError('Current password is incorrect', 401);
  }

  const hashedPassword = await hashPassword(new_password);
  await prisma.users.update({
    where: { id: userId },
    data: {
      password: hashedPassword,
      token_version: { increment: 1 },
      updated_at: new Date(),
    },
  });
};
