import * as brandService from '../services/brand.service.js';
import {
  CACHE_APP_PREFIX,
  cacheKeys,
  delCached,
  invalidateByPrefix,
} from '../services/cache.service.js';

export const create = async (req, res, next) => {
  try {
    const brand = await brandService.createBrand(req.body);
    await invalidateByPrefix(cacheKeys.brandsListPrefix);
    res.set('X-Cache-Invalidated', 'brands:list');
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
    await Promise.all([
      delCached(cacheKeys.brandById(brand.id)),
      invalidateByPrefix(
        cacheKeys.brandsListPrefix,
        cacheKeys.productsListPrefix,
        `${CACHE_APP_PREFIX}:entity:products:id:`
      ),
    ]);
    res.set('X-Cache-Invalidated', 'brands:list,brands:id,products');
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
    const brandId = req.validatedParams.id;
    await brandService.deleteBrand(brandId);
    await Promise.all([
      delCached(cacheKeys.brandById(brandId)),
      invalidateByPrefix(cacheKeys.brandsListPrefix, cacheKeys.productsListPrefix),
    ]);
    res.set('X-Cache-Invalidated', 'brands:list,brands:id,products:list');
    return res.status(200).json({
      status: 'ok',
      message: 'Brand deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};
