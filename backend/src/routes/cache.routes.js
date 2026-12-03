import { Router } from 'express';
import * as cacheController from '../controllers/cache.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticate, authorize('administrador'));

router.get('/keys', cacheController.getKeys);
router.delete('/flush', cacheController.flush);

export default router;
