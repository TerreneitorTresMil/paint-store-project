import { Router } from 'express';
import * as brandController from '../controllers/brand.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import {
  createBrandSchema,
  listBrandsQuerySchema,
  updateBrandSchema,
} from '../utils/brand.validators.js';
import { idParamSchema } from '../utils/common.validators.js';

const router = Router();

router.get('/', validateQuery(listBrandsQuerySchema), brandController.list);
router.get('/:id', validateParams(idParamSchema), brandController.getById);

router.post(
  '/',
  authenticate,
  authorize('administrador'),
  validateBody(createBrandSchema),
  brandController.create
);

router.patch(
  '/:id',
  authenticate,
  authorize('administrador'),
  validateParams(idParamSchema),
  validateBody(updateBrandSchema),
  brandController.update
);

router.delete(
  '/:id',
  authenticate,
  authorize('administrador'),
  validateParams(idParamSchema),
  brandController.remove
);

export default router;
