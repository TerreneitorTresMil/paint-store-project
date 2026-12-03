import { Router } from 'express';
import * as productController from '../controllers/product.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { idParamSchema } from '../utils/common.validators.js';
import {
  barcodeParamSchema,
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
  updateSaleStockSchema,
} from '../utils/product.validators.js';

const router = Router();

router.get('/', validateQuery(listProductsQuerySchema), productController.list);
router.get(
  '/barcode/:bar_code',
  validateParams(barcodeParamSchema),
  productController.getByBarcode
);
router.get('/:id', validateParams(idParamSchema), productController.getById);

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
