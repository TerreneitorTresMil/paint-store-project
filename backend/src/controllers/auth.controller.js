import * as authService from '../services/auth.service.js';
import { CACHE_PROFILES } from '../config/cacheProfiles.js';
import { cacheKeys, delCached, setCached } from '../services/cache.service.js';

export const register = async (req, res, next) => {
  try {
    const result = await authService.registerCustomer(req.body);
    return res.status(201).json({
      status: 'ok',
      message: 'Customer registered successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const result = await authService.loginUser(req.body);
    await delCached(cacheKeys.userMe(result.user.id));
    return res.status(200).json({
      status: 'ok',
      message: 'Login successful',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

export const recoverPassword = async (req, res, next) => {
  try {
    await authService.recoverUserPassword(req.body);
    return res.status(200).json({
      status: 'ok',
      message: 'A new password has been sent to your email address',
    });
  } catch (error) {
    return next(error);
  }
};

export const getMe = async (req, res) => {
  return res.status(200).json({
    status: 'ok',
    data: {
      user: req.user,
    },
  });
};

export const updateMe = async (req, res, next) => {
  try {
    const user = await authService.updateCurrentUser(req.user.id, req.body);
    const cacheKey = cacheKeys.userMe(user.id);
    const cachedPayload = { status: 'ok', data: { user } };

    await setCached(cacheKey, cachedPayload, CACHE_PROFILES.ENTITY_WRITE_THROUGH.ttlSeconds);

    res.set('X-Cache-Write', 'WRITE-THROUGH');
    res.set('X-Cache-Key', cacheKey);
    res.set('X-Cache-TTL', String(CACHE_PROFILES.ENTITY_WRITE_THROUGH.ttlSeconds));

    return res.status(200).json({
      status: 'ok',
      message: 'User profile updated successfully',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
};

export const refresh = async (req, res, next) => {
  try {
    const result = await authService.refreshSession(req.user, req.tokenVersion);
    return res.status(200).json({
      status: 'ok',
      message: 'Session extended successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

export const logout = async (req, res, next) => {
  try {
    await authService.logoutUser(req.user.id);
    await delCached(cacheKeys.userMe(req.user.id));
    return res.status(200).json({
      status: 'ok',
      message: 'Logged out successfully',
    });
  } catch (error) {
    return next(error);
  }
};

export const createStaff = async (req, res, next) => {
  try {
    const result = await authService.createStaffUser(req.body);
    return res.status(201).json({
      status: 'ok',
      message: 'Staff user created successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
