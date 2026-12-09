import { Router } from 'express';
import * as cartController from '../controllers/cart.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody, validateParams } from '../middlewares/validate.middleware.js';
import {
  addCartItemSchema,
  cartItemIdParamSchema,
  updateCartItemSchema,
} from '../utils/cart.validators.js';

const router = Router();

router.use(authenticate);

router.get('/', cartController.getCart);
router.post('/items', validateBody(addCartItemSchema), cartController.addItem);
router.patch(
  '/items/:itemId',
  validateParams(cartItemIdParamSchema),
  validateBody(updateCartItemSchema),
  cartController.updateItem
);
router.delete(
  '/items/:itemId',
  validateParams(cartItemIdParamSchema),
  cartController.removeItem
);
router.delete('/', cartController.clearCart);

export default router;
