import * as productService from '../services/product.service.js';
import { CACHE_PROFILES } from '../config/cacheProfiles.js';
import {
  cacheKeys,
  delCached,
  invalidateByPrefix,
  setCached,
} from '../services/cache.service.js';

export const create = async (req, res, next) => {
  try {
    const product = await productService.createProduct(req.body);
    await invalidateByPrefix(cacheKeys.productsListPrefix);
    res.set('X-Cache-Invalidated', 'products:list');
    return res.status(201).json({
      status: 'ok',
      message: 'Product created successfully',
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};

export const list = async (req, res, next) => {
  try {
    const result = await productService.listProducts(req.validatedQuery);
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
    const product = await productService.getProductById(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};

export const getByBarcode = async (req, res, next) => {
  try {
    const product = await productService.getProductByBarcode(
      req.validatedParams.bar_code
    );
    return res.status(200).json({
      status: 'ok',
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const product = await productService.updateProduct(req.validatedParams.id, req.body);
    const cacheKey = cacheKeys.productById(product.id);
    const cachedPayload = { status: 'ok', data: { product } };

    await Promise.all([
      setCached(cacheKey, cachedPayload, CACHE_PROFILES.ENTITY_WRITE_THROUGH.ttlSeconds),
      invalidateByPrefix(cacheKeys.productsListPrefix),
    ]);

    res.set('X-Cache-Write', 'WRITE-THROUGH');
    res.set('X-Cache-Key', cacheKey);
    res.set('X-Cache-TTL', String(CACHE_PROFILES.ENTITY_WRITE_THROUGH.ttlSeconds));
    res.set('X-Cache-Invalidated', 'products:list');

    return res.status(200).json({
      status: 'ok',
      message: 'Product updated successfully',
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateSaleStock = async (req, res, next) => {
  try {
    const product = await productService.updateProductSaleStock(
      req.validatedParams.id,
      req.body
    );
    const cacheKey = cacheKeys.productById(product.id);
    const cachedPayload = { status: 'ok', data: { product } };

    await Promise.all([
      setCached(cacheKey, cachedPayload, CACHE_PROFILES.ENTITY_WRITE_THROUGH.ttlSeconds),
      invalidateByPrefix(cacheKeys.productsListPrefix),
    ]);

    res.set('X-Cache-Write', 'WRITE-THROUGH');
    res.set('X-Cache-Key', cacheKey);
    res.set('X-Cache-TTL', String(CACHE_PROFILES.ENTITY_WRITE_THROUGH.ttlSeconds));
    res.set('X-Cache-Invalidated', 'products:list');

    return res.status(200).json({
      status: 'ok',
      message: 'Product sale stock updated successfully',
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    const productId = req.validatedParams.id;
    await productService.deleteProduct(productId);
    await Promise.all([
      delCached(cacheKeys.productById(productId)),
      invalidateByPrefix(cacheKeys.productsListPrefix),
    ]);
    res.set('X-Cache-Invalidated', 'products:list,products:id');
    return res.status(200).json({
      status: 'ok',
      message: 'Product deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};
