import { z } from 'zod';

export const cartItemIdParamSchema = z.object({
  itemId: z.coerce
    .number({ message: 'Item ID must be a valid number' })
    .int('Item ID must be an integer')
    .positive('Item ID must be a positive integer'),
});

export const addCartItemSchema = z.object({
  product_id: z
    .number({ error: 'product_id is required' })
    .int('product_id must be an integer')
    .positive('product_id must be positive'),
  quantity: z
    .number({ error: 'quantity is required' })
    .int('quantity must be an integer')
    .positive('quantity must be at least 1'),
  merge: z.boolean().optional().default(true),
});

export const updateCartItemSchema = z.object({
  quantity: z
    .number({ error: 'quantity is required' })
    .int('quantity must be an integer')
    .positive('quantity must be at least 1'),
});
