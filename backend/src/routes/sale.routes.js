import { Router } from 'express';
import * as saleController from '../controllers/sale.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { idParamSchema } from '../utils/common.validators.js';
import {
  checkoutSaleSchema,
  createDirectSaleSchema,
  listSalesQuerySchema,
  updateSaleStatusSchema,
} from '../utils/sale.validators.js';

const router = Router();

router.use(authenticate);

router.post(
  '/checkout',
  validateBody(checkoutSaleSchema),
  saleController.checkout
);

router.post(
  '/',
  authorize('administrador', 'vendedor'),
  validateBody(createDirectSaleSchema),
  saleController.createDirect
);

router.get('/', validateQuery(listSalesQuerySchema), saleController.list);

router.get('/:id/invoice', validateParams(idParamSchema), saleController.getInvoice);
router.get('/:id', validateParams(idParamSchema), saleController.getById);

router.patch(
  '/:id/status',
  authorize('administrador', 'vendedor'),
  validateParams(idParamSchema),
  validateBody(updateSaleStatusSchema),
  saleController.updateStatus
);

router.delete(
  '/:id',
  authorize('administrador'),
  validateParams(idParamSchema),
  saleController.remove
);

export default router;
