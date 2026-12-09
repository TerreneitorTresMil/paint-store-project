import * as roleService from '../services/role.service.js';
import {
  CACHE_APP_PREFIX,
  invalidateByPrefix,
} from '../services/cache.service.js';

export const list = async (req, res, next) => {
  try {
    const result = await roleService.listRoles(req.validatedQuery);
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
    const role = await roleService.getRoleById(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      data: { role },
    });
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const { role, statusChanged } = await roleService.updateRole(
      req.validatedParams.id,
      req.body
    );

    if (statusChanged) {
      await invalidateByPrefix(`${CACHE_APP_PREFIX}:entity:users:me:`);
    }

    return res.status(200).json({
      status: 'ok',
      message: 'Role updated successfully',
      data: { role },
    });
  } catch (error) {
    return next(error);
  }
};
