import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { hashPassword, comparePassword } from '../utils/password.js';
import { signAccessToken } from '../utils/jwt.js';
import { formatUser } from '../middlewares/auth.middleware.js';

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

const ROLE_TO_POSITION = {
  administrador: 'administrator',
  vendedor: 'seller',
};

export const registerCustomer = async (data) => {
  const clientRole = await prisma.rol.findFirst({
    where: {
      name: 'cliente',
      rol_status: 'active',
    },
  });

  if (!clientRole) {
    throw new AppError('Customer role is not configured or inactive', 500);
  }

  const hashedPassword = await hashPassword(data.password);
  const now = new Date();

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.users.create({
      data: {
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email,
        password: hashedPassword,
        recovery_email: data.recovery_email ?? null,
        rol_id: clientRole.id,
        user_status: 'active',
        created_at: now,
      },
    });

    await tx.customer.create({
      data: {
        user_id: createdUser.id,
        RIF: data.RIF,
        id_card: data.id_card,
        address: data.address,
        created_at: now,
      },
    });

    await tx.cart.create({
      data: {
        user_id: createdUser.id,
        created_at: now,
      },
    });

    return tx.users.findUnique({
      where: { id: createdUser.id },
      select: USER_PUBLIC_SELECT,
    });
  });

  const token = signAccessToken({
    sub: user.id,
    role: user.rol.name,
    rolId: user.rol_id,
  });

  return {
    token,
    user: formatUser(user),
  };
};

export const loginUser = async ({ email, password }) => {
  const user = await prisma.users.findUnique({
    where: { email },
    select: {
      ...USER_PUBLIC_SELECT,
      password: true,
    },
  });

  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const isPasswordValid = await comparePassword(password, user.password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  if (user.user_status !== 'active' || user.rol?.rol_status !== 'active') {
    throw new AppError('Account is inactive or suspended', 403);
  }

  const token = signAccessToken({
    sub: user.id,
    role: user.rol.name,
    rolId: user.rol_id,
  });

  return {
    token,
    user: formatUser(user),
  };
};

export const createStaffUser = async (data) => {
  const targetRole = await prisma.rol.findFirst({
    where: {
      name: data.role,
      rol_status: 'active',
    },
  });

  if (!targetRole) {
    throw new AppError(`Role '${data.role}' is not available`, 400);
  }

  const position = ROLE_TO_POSITION[data.role];
  const hashedPassword = await hashPassword(data.password);
  const now = new Date();

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.users.create({
      data: {
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email,
        password: hashedPassword,
        recovery_email: data.recovery_email ?? null,
        rol_id: targetRole.id,
        user_status: 'active',
        created_at: now,
      },
    });

    await tx.employee.create({
      data: {
        user_id: createdUser.id,
        id_card: data.id_card,
        address: data.address,
        position,
        created_at: now,
      },
    });

    return tx.users.findUnique({
      where: { id: createdUser.id },
      select: USER_PUBLIC_SELECT,
    });
  });

  return {
    user: formatUser(user),
  };
};
