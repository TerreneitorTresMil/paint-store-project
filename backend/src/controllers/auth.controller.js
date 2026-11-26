import * as authService from '../services/auth.service.js';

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
    return res.status(200).json({
      status: 'ok',
      message: 'Login successful',
      data: result,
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
