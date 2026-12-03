import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { CACHE_PROFILES } from '../config/cacheProfiles.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { cacheResponse } from '../middlewares/cache.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { cacheKeys } from '../services/cache.service.js';
import {
  registerSchema,
  loginSchema,
  createStaffSchema,
  updateMeSchema,
} from '../utils/auth.validators.js';

const router = Router();

router.post('/register', validate(registerSchema), authController.register);
router.post('/login', validate(loginSchema), authController.login);
router.get(
  '/me',
  authenticate,
  cacheResponse({
    profile: CACHE_PROFILES.ENTITY_WRITE_THROUGH,
    keyBuilder: (req) => cacheKeys.userMe(req.user.id),
  }),
  authController.getMe
);
router.patch('/me', authenticate, validate(updateMeSchema), authController.updateMe);
router.post('/refresh', authenticate, authController.refresh);
router.post('/logout', authenticate, authController.logout);
router.post(
  '/staff',
  authenticate,
  authorize('administrador'),
  validate(createStaffSchema),
  authController.createStaff
);

export default router;
