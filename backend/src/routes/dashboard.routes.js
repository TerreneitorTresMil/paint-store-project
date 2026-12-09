import { Router } from 'express';
import * as dashboardController from '../controllers/dashboard.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateQuery } from '../middlewares/validate.middleware.js';
import { dashboardSummaryQuerySchema } from '../utils/dashboard.validators.js';

const router = Router();

router.use(authenticate);

router.get(
  '/summary',
  validateQuery(dashboardSummaryQuerySchema),
  dashboardController.getSummary
);

export default router;
