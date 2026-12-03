import { z } from 'zod';
import { paginationQuerySchema } from './common.validators.js';

export const purchaseBatchItemSchema = z.object({
  product_id: z
    .number({ error: 'product_id is required' })
    .int('product_id must be an integer')
    .positive('product_id must be positive'),
  unitary_price: z
    .number({ error: 'unitary_price is required' })
    .finite('unitary_price must be a finite number')
    .positive('unitary_price must be greater than 0'),
  product_intake: z
    .number({ error: 'product_intake is required' })
    .int('product_intake must be an integer')
    .min(1, 'product_intake must be at least 1'),
});

export const createInventoryPurchaseSchema = z.object({
  distributor_id: z
    .number({ error: 'distributor_id is required' })
    .int('distributor_id must be an integer')
    .positive('distributor_id must be positive'),
  date_time: z.coerce
    .date({ error: 'date_time must be a valid date/time' })
    .optional(),
  items: z
    .array(purchaseBatchItemSchema, { error: 'items must be an array' })
    .min(1, 'At least one inventory batch item is required'),
});

export const listInventoryPurchasesQuerySchema = paginationQuerySchema
  .omit({ search: true })
  .extend({
    distributor_id: z.coerce.number().int().positive().optional(),
    from_date: z.coerce.date().optional(),
    to_date: z.coerce.date().optional(),
  })
  .refine(
    (data) =>
      !data.from_date || !data.to_date || data.from_date <= data.to_date,
    {
      message: 'from_date cannot be later than to_date',
      path: ['from_date'],
    }
  );
