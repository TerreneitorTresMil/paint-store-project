import { z } from 'zod';
import { optionalBooleanQuery, paginationQuerySchema } from './common.validators.js';

export const adjustInventoryBatchSchema = z.object({
  available_quantity: z
    .number({ error: 'available_quantity is required' })
    .int('available_quantity must be an integer')
    .min(0, 'available_quantity cannot be negative'),
});

export const listInventoryBatchesQuerySchema = paginationQuerySchema
  .omit({ search: true })
  .extend({
    product_id: z.coerce.number().int().positive().optional(),
    purchase_id: z.coerce.number().int().positive().optional(),
    distributor_id: z.coerce.number().int().positive().optional(),
    in_stock_only: optionalBooleanQuery,
  });
