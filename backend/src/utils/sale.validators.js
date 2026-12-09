import { z } from 'zod';
import { paginationQuerySchema } from './common.validators.js';
import { recipeSpecSchema } from './recipe.validators.js';

const SALE_STATUSES = ['processing', 'completed'];

export const checkoutCustomRecipeSchema = recipeSpecSchema.extend({
  cart_item_id: z
    .number({ error: 'cart_item_id is required' })
    .int('cart_item_id must be an integer')
    .positive('cart_item_id must be positive'),
});

export const checkoutSaleSchema = z.object({
  customer_id: z
    .number()
    .int('customer_id must be an integer')
    .positive('customer_id must be positive')
    .optional(),
  date_time: z.coerce
    .date({ message: 'date_time must be a valid ISO date' })
    .optional(),
  status: z.enum(SALE_STATUSES).optional(),
  custom_recipes: z.array(checkoutCustomRecipeSchema).optional().default([]),
});

export const directSaleItemSchema = z.object({
  product_id: z
    .number({ error: 'product_id is required' })
    .int('product_id must be an integer')
    .positive('product_id must be positive'),
  quantity: z
    .number({ error: 'quantity is required' })
    .int('quantity must be an integer')
    .positive('quantity must be at least 1'),
  prepared_recipe: recipeSpecSchema.optional(),
});

export const createDirectSaleSchema = z.object({
  customer_id: z
    .number({ error: 'customer_id is required' })
    .int('customer_id must be an integer')
    .positive('customer_id must be positive'),
  date_time: z.coerce
    .date({ message: 'date_time must be a valid ISO date' })
    .optional(),
  status: z.enum(SALE_STATUSES).optional().default('processing'),
  items: z
    .array(directSaleItemSchema, { error: 'items array is required' })
    .min(1, 'At least one item is required'),
});

export const updateSaleStatusSchema = z.object({
  status: z.enum(SALE_STATUSES, {
    message: 'status must be processing or completed',
  }),
});

export const listSalesQuerySchema = paginationQuerySchema
  .extend({
    status: z.enum(SALE_STATUSES).optional(),
    customer_id: z.coerce.number().int().positive().optional(),
    employee_id: z.coerce.number().int().positive().optional(),
    from_date: z.coerce.date({ message: 'Invalid from_date' }).optional(),
    to_date: z.coerce.date({ message: 'Invalid to_date' }).optional(),
  })
  .refine(
    (data) => !data.from_date || !data.to_date || data.from_date <= data.to_date,
    {
      message: 'from_date cannot be later than to_date',
      path: ['from_date'],
    }
  );
