import { Router } from 'express';
import * as inventoryBatchController from '../controllers/inventoryBatch.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { idParamSchema } from '../utils/common.validators.js';
import {
  adjustInventoryBatchSchema,
  listInventoryBatchesQuerySchema,
} from '../utils/inventoryBatch.validators.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize('administrador', 'vendedor'),
  validateQuery(listInventoryBatchesQuerySchema),
  inventoryBatchController.list
);

router.get(
  '/:id',
  authorize('administrador', 'vendedor'),
  validateParams(idParamSchema),
  inventoryBatchController.getById
);

router.patch(
  '/:id',
  authorize('administrador'),
  validateParams(idParamSchema),
  validateBody(adjustInventoryBatchSchema),
  inventoryBatchController.adjust
);

export default router;
