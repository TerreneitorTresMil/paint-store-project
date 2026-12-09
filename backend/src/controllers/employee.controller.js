import * as employeeService from '../services/employee.service.js';
import { cacheKeys, delCached } from '../services/cache.service.js';

export const list = async (req, res, next) => {
  try {
    const result = await employeeService.listEmployees(req.validatedQuery);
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
    const employee = await employeeService.getEmployeeById(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      data: { employee },
    });
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const { employee, affectedUserId } = await employeeService.updateEmployee(
      req.validatedParams.id,
      req.body
    );

    if (affectedUserId) {
      await delCached(cacheKeys.userMe(affectedUserId));
    }

    return res.status(200).json({
      status: 'ok',
      message: 'Employee updated successfully',
      data: { employee },
    });
  } catch (error) {
    return next(error);
  }
};
