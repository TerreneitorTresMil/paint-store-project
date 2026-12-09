import * as cartService from '../services/cart.service.js';

export const getCart = async (req, res, next) => {
  try {
    const cart = await cartService.getMyCart(req.user.id);
    return res.status(200).json({
      status: 'ok',
      data: { cart },
    });
  } catch (error) {
    return next(error);
  }
};

export const addItem = async (req, res, next) => {
  try {
    const cart = await cartService.addCartItem(req.user.id, req.body);
    return res.status(200).json({
      status: 'ok',
      message: 'Item added to cart successfully',
      data: { cart },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateItem = async (req, res, next) => {
  try {
    const cart = await cartService.updateCartItemQuantity(
      req.user.id,
      req.validatedParams.itemId,
      req.body
    );
    return res.status(200).json({
      status: 'ok',
      message: 'Cart item updated successfully',
      data: { cart },
    });
  } catch (error) {
    return next(error);
  }
};

export const removeItem = async (req, res, next) => {
  try {
    const cart = await cartService.removeCartItem(
      req.user.id,
      req.validatedParams.itemId
    );
    return res.status(200).json({
      status: 'ok',
      message: 'Cart item removed successfully',
      data: { cart },
    });
  } catch (error) {
    return next(error);
  }
};

export const clearCart = async (req, res, next) => {
  try {
    const cart = await cartService.clearMyCart(req.user.id);
    return res.status(200).json({
      status: 'ok',
      message: 'Cart cleared successfully',
      data: { cart },
    });
  } catch (error) {
    return next(error);
  }
};
