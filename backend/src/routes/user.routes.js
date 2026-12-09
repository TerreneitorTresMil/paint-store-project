import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { authLimiter } from '../middlewares/rateLimit.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { idParamSchema } from '../utils/common.validators.js';
import {
  changePasswordSchema,
  listUsersQuerySchema,
  updateUserStatusSchema,
} from '../utils/user.validators.js';

const router = Router();

router.use(authenticate);

router.patch(
  '/me/password',
  authLimiter,
  validateBody(changePasswordSchema),
  userController.changePassword
);

router.get(
  '/',
  authorize('administrador'),
  validateQuery(listUsersQuerySchema),
  userController.list
);

router.get(
  '/:id',
  authorize('administrador'),
  validateParams(idParamSchema),
  userController.getById
);

router.patch(
  '/:id/status',
  authorize('administrador'),
  validateParams(idParamSchema),
  validateBody(updateUserStatusSchema),
  userController.updateStatus
);

export default router;
