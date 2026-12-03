import * as inventoryBatchService from '../services/inventoryBatch.service.js';
import { cacheKeys, delCached, invalidateByPrefix } from '../services/cache.service.js';

export const list = async (req, res, next) => {
  try {
    const result = await inventoryBatchService.listInventoryBatches(req.validatedQuery);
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
    const batch = await inventoryBatchService.getInventoryBatchById(
      req.validatedParams.id
    );
    return res.status(200).json({
      status: 'ok',
      data: { batch },
    });
  } catch (error) {
    return next(error);
  }
};

export const adjust = async (req, res, next) => {
  try {
    const batch = await inventoryBatchService.adjustInventoryBatch(
      req.validatedParams.id,
      req.body
    );
    await Promise.all([
      invalidateByPrefix(cacheKeys.productsListPrefix),
      batch?.product_id ? delCached(cacheKeys.productById(batch.product_id)) : Promise.resolve(),
    ]);
    return res.status(200).json({
      status: 'ok',
      message: 'Inventory batch adjusted successfully',
      data: { batch },
    });
  } catch (error) {
    return next(error);
  }
};
