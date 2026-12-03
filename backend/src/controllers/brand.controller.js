import * as brandService from '../services/brand.service.js';

export const create = async (req, res, next) => {
  try {
    const brand = await brandService.createBrand(req.body);
    return res.status(201).json({
      status: 'ok',
      message: 'Brand created successfully',
      data: { brand },
    });
  } catch (error) {
    return next(error);
  }
};

export const list = async (req, res, next) => {
  try {
    const result = await brandService.listBrands(req.validatedQuery);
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
    const brand = await brandService.getBrandById(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      data: { brand },
    });
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const brand = await brandService.updateBrand(req.validatedParams.id, req.body);
    return res.status(200).json({
      status: 'ok',
      message: 'Brand updated successfully',
      data: { brand },
    });
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await brandService.deleteBrand(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      message: 'Brand deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};
