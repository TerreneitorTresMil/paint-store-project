import * as customerService from '../services/customer.service.js';

export const create = async (req, res, next) => {
  try {
    const customer = await customerService.createCustomer(req.body);
    return res.status(201).json({
      status: 'ok',
      message: 'Customer created successfully',
      data: { customer },
    });
  } catch (error) {
    return next(error);
  }
};

export const list = async (req, res, next) => {
  try {
    const result = await customerService.listCustomers(req.validatedQuery);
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
    const customer = await customerService.getCustomerById(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      data: { customer },
    });
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const customer = await customerService.updateCustomer(
      req.validatedParams.id,
      req.body
    );
    return res.status(200).json({
      status: 'ok',
      message: 'Customer updated successfully',
      data: { customer },
    });
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await customerService.deleteCustomer(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      message: 'Customer deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};
