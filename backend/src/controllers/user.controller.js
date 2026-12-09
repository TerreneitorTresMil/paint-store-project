import * as userService from '../services/user.service.js';
import { cacheKeys, delCached } from '../services/cache.service.js';

export const list = async (req, res, next) => {
  try {
    const result = await userService.listUsers(req.validatedQuery);
    return res.status(200).json({
      status: 'ok',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const user = await userService.getUserById(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const user = await userService.updateUserStatus(
      req.user.id,
      req.validatedParams.id,
      req.body
    );
    await delCached(cacheKeys.userMe(user.id));
    return res.status(200).json({
      status: 'ok',
      message: 'User status updated successfully',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    await userService.changeMyPassword(req.user.id, req.body);
    await delCached(cacheKeys.userMe(req.user.id));
    return res.status(200).json({
      status: 'ok',
      message: 'Password updated successfully. Please sign in again.',
    });
  } catch (error) {
    return next(error);
  }
};
