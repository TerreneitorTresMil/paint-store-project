import { Router } from 'express';
import * as productController from '../controllers/product.controller.js';
import { CACHE_PROFILES } from '../config/cacheProfiles.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { cacheResponse } from '../middlewares/cache.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { cacheKeys } from '../services/cache.service.js';
import { idParamSchema } from '../utils/common.validators.js';
import {
  barcodeParamSchema,
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
  updateSaleStockSchema,
} from '../utils/product.validators.js';

const router = Router();

router.get(
  '/',
  validateQuery(listProductsQuerySchema),
  cacheResponse({
    profile: CACHE_PROFILES.CATALOG_ASIDE,
    keyBuilder: (req) => cacheKeys.productsList(req.validatedQuery),
  }),
  productController.list
);
router.get(
  '/barcode/:bar_code',
  validateParams(barcodeParamSchema),
  productController.getByBarcode
);
router.get(
  '/:id',
  validateParams(idParamSchema),
  cacheResponse({
    profile: CACHE_PROFILES.ENTITY_WRITE_THROUGH,
    keyBuilder: (req) => cacheKeys.productById(req.validatedParams.id),
  }),
  productController.getById
);

router.post(
  '/',
  authenticate,
  authorize('administrador'),
  validateBody(createProductSchema),
  productController.create
);

router.patch(
  '/:id',
  authenticate,
  authorize('administrador'),
  validateParams(idParamSchema),
  validateBody(updateProductSchema),
  productController.update
);

router.patch(
  '/:id/sale-stock',
  authenticate,
  authorize('administrador'),
  validateParams(idParamSchema),
  validateBody(updateSaleStockSchema),
  productController.updateSaleStock
);

router.delete(
  '/:id',
  authenticate,
  authorize('administrador'),
  validateParams(idParamSchema),
  productController.remove
);

export default router;
