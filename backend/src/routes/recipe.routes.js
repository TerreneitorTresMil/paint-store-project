import { Router } from 'express';
import * as recipeController from '../controllers/recipe.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middlewares/validate.middleware.js';
import { idParamSchema } from '../utils/common.validators.js';
import {
  createRecipeSchema,
  listRecipesQuerySchema,
  previewRecipeSchema,
  updateRecipeSchema,
} from '../utils/recipe.validators.js';

const router = Router();

router.use(authenticate);

router.post(
  '/preview',
  validateBody(previewRecipeSchema),
  recipeController.preview
);

router.get('/', validateQuery(listRecipesQuerySchema), recipeController.list);
router.get('/:id', validateParams(idParamSchema), recipeController.getById);

router.post(
  '/',
  authorize('administrador', 'vendedor'),
  validateBody(createRecipeSchema),
  recipeController.create
);

router.patch(
  '/:id',
  authorize('administrador', 'vendedor'),
  validateParams(idParamSchema),
  validateBody(updateRecipeSchema),
  recipeController.update
);

router.delete(
  '/:id',
  authorize('administrador', 'vendedor'),
  validateParams(idParamSchema),
  recipeController.remove
);

export default router;
