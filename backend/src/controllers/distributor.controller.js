import * as distributorService from '../services/distributor.service.js';

export const create = async (req, res, next) => {
  try {
    const distributor = await distributorService.createDistributor(req.body);
    return res.status(201).json({
      status: 'ok',
      message: 'Distributor created successfully',
      data: { distributor },
    });
  } catch (error) {
    return next(error);
  }
};

export const list = async (req, res, next) => {
  try {
    const result = await distributorService.listDistributors(req.validatedQuery);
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
    const distributor = await distributorService.getDistributorById(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      data: { distributor },
    });
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const distributor = await distributorService.updateDistributor(
      req.validatedParams.id,
      req.body
    );
    return res.status(200).json({
      status: 'ok',
      message: 'Distributor updated successfully',
      data: { distributor },
    });
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await distributorService.deleteDistributor(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      message: 'Distributor deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};
