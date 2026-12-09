import { Router } from 'express';
import * as customerController from '../controllers/customer.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { idParamSchema } from '../utils/common.validators.js';
import {
  createCustomerSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from '../utils/customer.validators.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize('administrador', 'vendedor'),
  validateQuery(listCustomersQuerySchema),
  customerController.list
);

router.get(
  '/:id',
  authorize('administrador', 'vendedor'),
  validateParams(idParamSchema),
  customerController.getById
);

router.post(
  '/',
  authorize('administrador', 'vendedor'),
  validateBody(createCustomerSchema),
  customerController.create
);

router.patch(
  '/:id',
  authorize('administrador', 'vendedor'),
  validateParams(idParamSchema),
  validateBody(updateCustomerSchema),
  customerController.update
);

router.delete(
  '/:id',
  authorize('administrador'),
  validateParams(idParamSchema),
  customerController.remove
);

export default router;
