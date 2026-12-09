import * as saleService from '../services/sale.service.js';
import {
  cacheKeys,
  delCached,
  invalidateByPrefix,
} from '../services/cache.service.js';

const invalidateAffectedProductsCache = async (productIds = []) => {
  await Promise.all([
    invalidateByPrefix(cacheKeys.productsListPrefix),
    ...productIds.map((productId) => delCached(cacheKeys.productById(productId))),
  ]);
};

export const checkout = async (req, res, next) => {
  try {
    const { sale, affectedProductIds } = await saleService.checkoutFromCart(
      req.user,
      req.body
    );
    await invalidateAffectedProductsCache(affectedProductIds);
    return res.status(201).json({
      status: 'ok',
      message: 'Sale checked out successfully',
      data: { sale },
    });
  } catch (error) {
    return next(error);
  }
};

export const createDirect = async (req, res, next) => {
  try {
    const { sale, affectedProductIds } = await saleService.createDirectSale(
      req.user,
      req.body
    );
    await invalidateAffectedProductsCache(affectedProductIds);
    return res.status(201).json({
      status: 'ok',
      message: 'Sale created successfully',
      data: { sale },
    });
  } catch (error) {
    return next(error);
  }
};

export const list = async (req, res, next) => {
  try {
    const result = await saleService.listSales(req.user, req.validatedQuery);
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
    const sale = await saleService.getSaleById(req.user, req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      data: { sale },
    });
  } catch (error) {
    return next(error);
  }
};

export const getInvoice = async (req, res, next) => {
  try {
    const invoice = await saleService.getSaleInvoice(
      req.user,
      req.validatedParams.id
    );
    return res.status(200).json({
      status: 'ok',
      data: { invoice },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const sale = await saleService.updateSaleStatus(
      req.validatedParams.id,
      req.body
    );
    return res.status(200).json({
      status: 'ok',
      message: 'Sale status updated successfully',
      data: { sale },
    });
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    const { affectedProductIds } = await saleService.cancelAndDeleteSale(
      req.validatedParams.id
    );
    await invalidateAffectedProductsCache(affectedProductIds);
    return res.status(200).json({
      status: 'ok',
      message: 'Sale cancelled and deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};
