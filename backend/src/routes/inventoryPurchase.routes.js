import { Router } from 'express';
import * as inventoryPurchaseController from '../controllers/inventoryPurchase.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { idParamSchema } from '../utils/common.validators.js';
import {
  createInventoryPurchaseSchema,
  listInventoryPurchasesQuerySchema,
} from '../utils/inventoryPurchase.validators.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize('administrador', 'vendedor'),
  validateQuery(listInventoryPurchasesQuerySchema),
  inventoryPurchaseController.list
);

router.get(
  '/:id',
  authorize('administrador', 'vendedor'),
  validateParams(idParamSchema),
  inventoryPurchaseController.getById
);

router.post(
  '/',
  authorize('administrador', 'vendedor'),
  validateBody(createInventoryPurchaseSchema),
  inventoryPurchaseController.create
);

router.delete(
  '/:id',
  authorize('administrador'),
  validateParams(idParamSchema),
  inventoryPurchaseController.remove
);

export default router;
