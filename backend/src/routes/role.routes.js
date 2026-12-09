import { Router } from 'express';
import * as roleController from '../controllers/role.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { idParamSchema } from '../utils/common.validators.js';
import { listRolesQuerySchema, updateRoleSchema } from '../utils/role.validators.js';

const router = Router();

router.use(authenticate, authorize('administrador'));

router.get('/', validateQuery(listRolesQuerySchema), roleController.list);
router.get('/:id', validateParams(idParamSchema), roleController.getById);
router.patch(
  '/:id',
  validateParams(idParamSchema),
  validateBody(updateRoleSchema),
  roleController.update
);

export default router;
