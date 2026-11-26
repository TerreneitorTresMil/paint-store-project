import prisma from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { verifyAccessToken } from '../utils/jwt.js';

export const formatUser = (user) => ({
  id: user.id,
  first_name: user.first_name,
  last_name: user.last_name,
  email: user.email,
  recovery_email: user.recovery_email,
  user_status: user.user_status,
  rol_id: user.rol_id,
  role: user.rol?.name || null,
  customer: user.customer || null,
  employee: Array.isArray(user.employee) ? user.employee[0] || null : user.employee || null,
  created_at: user.created_at,
  updated_at: user.updated_at,
});

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new AppError('Authentication token is required', 401));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new AppError('Authentication token is required', 401));
    }

    const payload = verifyAccessToken(token);
    const userId = Number(payload.sub);

    if (!Number.isInteger(userId) || typeof payload.tokenVersion !== 'number') {
      return next(new AppError('Invalid token payload', 401));
    }

    const user = await prisma.users.findUnique({
      where: { id: userId },
      select: {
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
      },
    });

    if (!user) {
      return next(new AppError('User associated with this token no longer exists', 401));
    }

    if (user.user_status !== 'active' || user.rol?.rol_status !== 'active') {
      return next(new AppError('Account is inactive or suspended', 403));
    }

    if (user.token_version !== payload.tokenVersion) {
      return next(
        new AppError('Session invalidated: logged out or opened on another device', 401)
      );
    }

    req.user = formatUser(user);
    req.tokenVersion = user.token_version;
    return next();
  } catch (error) {
    return next(error);
  }
};

export const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(new AppError('Insufficient permissions for this action', 403));
  }

  return next();
};
