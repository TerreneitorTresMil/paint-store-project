import * as inventoryPurchaseService from '../services/inventoryPurchase.service.js';
import {
  CACHE_APP_PREFIX,
  cacheKeys,
  invalidateByPrefix,
} from '../services/cache.service.js';

export const create = async (req, res, next) => {
  try {
    const purchase = await inventoryPurchaseService.createInventoryPurchase(req.body);
    await invalidateByPrefix(
      cacheKeys.productsListPrefix,
      `${CACHE_APP_PREFIX}:entity:products:id:`
    );
    return res.status(201).json({
      status: 'ok',
      message: 'Inventory purchase registered successfully',
      data: { purchase },
    });
  } catch (error) {
    return next(error);
  }
};

export const list = async (req, res, next) => {
  try {
    const result = await inventoryPurchaseService.listInventoryPurchases(
      req.validatedQuery
    );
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
    const purchase = await inventoryPurchaseService.getInventoryPurchaseById(
      req.validatedParams.id
    );
    return res.status(200).json({
      status: 'ok',
      data: { purchase },
    });
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await inventoryPurchaseService.deleteInventoryPurchase(req.validatedParams.id);
    await invalidateByPrefix(
      cacheKeys.productsListPrefix,
      `${CACHE_APP_PREFIX}:entity:products:id:`
    );
    return res.status(200).json({
      status: 'ok',
      message: 'Inventory purchase reverted and deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};
