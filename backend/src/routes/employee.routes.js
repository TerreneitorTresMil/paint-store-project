import { Router } from 'express';
import * as employeeController from '../controllers/employee.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { idParamSchema } from '../utils/common.validators.js';
import {
  listEmployeesQuerySchema,
  updateEmployeeSchema,
} from '../utils/employee.validators.js';

const router = Router();

router.use(authenticate, authorize('administrador'));

router.get('/', validateQuery(listEmployeesQuerySchema), employeeController.list);
router.get('/:id', validateParams(idParamSchema), employeeController.getById);
router.patch(
  '/:id',
  validateParams(idParamSchema),
  validateBody(updateEmployeeSchema),
  employeeController.update
);

export default router;
