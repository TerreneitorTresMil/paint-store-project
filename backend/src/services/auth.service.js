import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { hashPassword, comparePassword, generateTemporaryPassword } from '../utils/password.js';
import { sendPasswordRecoveryEmail } from '../utils/mailer.js';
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
  token_version: true,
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
    tokenVersion: user.token_version,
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

  // Increment token_version to invalidate any previous active session on other devices
  const updatedUser = await prisma.users.update({
    where: { id: user.id },
    data: {
      token_version: { increment: 1 },
      updated_at: new Date(),
    },
    select: USER_PUBLIC_SELECT,
  });

  const token = signAccessToken({
    sub: updatedUser.id,
    role: updatedUser.rol.name,
    rolId: updatedUser.rol_id,
    tokenVersion: updatedUser.token_version,
  });

  return {
    token,
    user: formatUser(updatedUser),
  };
};

export const recoverUserPassword = async ({ email }) => {
  const user = await prisma.users.findUnique({
    where: { email },
    select: {
      id: true,
      first_name: true,
      email: true,
      user_status: true,
      rol: { select: { rol_status: true } },
    },
  });

  if (!user) {
    throw new AppError('No account was found with this email address', 404);
  }

  if (user.user_status !== 'active' || user.rol?.rol_status !== 'active') {
    throw new AppError('Account is inactive or suspended', 403);
  }

  const newPassword = generateTemporaryPassword();

  // 1) Send the email first. If delivery fails this throws and the DB is never touched.
  await sendPasswordRecoveryEmail({
    to: user.email,
    firstName: user.first_name,
    newPassword,
  });

  // 2) Email delivered: hash and overwrite the password.
  //    token_version is incremented to invalidate any active session (JWT).
  const hashedPassword = await hashPassword(newPassword);

  await prisma.users.update({
    where: { id: user.id },
    data: {
      password: hashedPassword,
      token_version: { increment: 1 },
      updated_at: new Date(),
    },
  });
};

export const refreshSession = async (user, tokenVersion) => {
  const token = signAccessToken({
    sub: user.id,
    role: user.role,
    rolId: user.rol_id,
    tokenVersion,
  });

  return {
    token,
    user,
  };
};

export const logoutUser = async (userId) => {
  await prisma.users.update({
    where: { id: userId },
    data: {
      token_version: { increment: 1 },
      updated_at: new Date(),
    },
  });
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

export const updateCurrentUser = async (userId, data) => {
  const now = new Date();

  const updatedUser = await prisma.$transaction(async (tx) => {
    const existing = await tx.users.findUnique({
      where: { id: userId },
      select: USER_PUBLIC_SELECT,
    });

    if (!existing) {
      throw new AppError('User not found', 404);
    }

    const userUpdateData = { updated_at: now };
    if (data.first_name !== undefined) userUpdateData.first_name = data.first_name;
    if (data.last_name !== undefined) userUpdateData.last_name = data.last_name;
    if (data.recovery_email !== undefined) userUpdateData.recovery_email = data.recovery_email;

    await tx.users.update({
      where: { id: userId },
      data: userUpdateData,
    });

    if (data.address !== undefined) {
      if (existing.customer) {
        await tx.customer.update({
          where: { id: existing.customer.id },
          data: {
            address: data.address,
            updated_at: now,
          },
        });
      } else if (Array.isArray(existing.employee) && existing.employee[0]) {
        await tx.employee.update({
          where: { id: existing.employee[0].id },
          data: {
            address: data.address,
            updated_at: now,
          },
        });
      }
    }

    return tx.users.findUnique({
      where: { id: userId },
      select: USER_PUBLIC_SELECT,
    });
  });

  return formatUser(updatedUser);
};
