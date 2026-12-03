import { Router } from 'express';
import * as distributorController from '../controllers/distributor.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { idParamSchema } from '../utils/common.validators.js';
import {
  createDistributorSchema,
  listDistributorsQuerySchema,
  updateDistributorSchema,
} from '../utils/distributor.validators.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize('administrador', 'vendedor'),
  validateQuery(listDistributorsQuerySchema),
  distributorController.list
);

router.get(
  '/:id',
  authorize('administrador', 'vendedor'),
  validateParams(idParamSchema),
  distributorController.getById
);

router.post(
  '/',
  authorize('administrador'),
  validateBody(createDistributorSchema),
  distributorController.create
);

router.patch(
  '/:id',
  authorize('administrador'),
  validateParams(idParamSchema),
  validateBody(updateDistributorSchema),
  distributorController.update
);

router.delete(
  '/:id',
  authorize('administrador'),
  validateParams(idParamSchema),
  distributorController.remove
);

export default router;
