import { z } from 'zod';
import {
  optionalBooleanQuery,
  paginationQuerySchema,
} from './common.validators.js';

export const createCustomerSchema = z.object({
  RIF: z
    .string({ error: 'RIF is required' })
    .trim()
    .toUpperCase()
    .min(3, 'RIF must be at least 3 characters')
    .max(20, 'RIF must be at most 20 characters'),
  id_card: z
    .string({ error: 'ID card is required' })
    .trim()
    .min(5, 'ID card must be at least 5 characters')
    .max(20, 'ID card must be at most 20 characters'),
  address: z
    .string({ error: 'Address is required' })
    .trim()
    .min(5, 'Address must be at least 5 characters')
    .max(70, 'Address must be at most 70 characters'),
});

export const updateCustomerSchema = z
  .object({
    RIF: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, 'RIF must be at least 3 characters')
      .max(20, 'RIF must be at most 20 characters')
      .optional(),
    id_card: z
      .string()
      .trim()
      .min(5, 'ID card must be at least 5 characters')
      .max(20, 'ID card must be at most 20 characters')
      .optional(),
    address: z
      .string()
      .trim()
      .min(5, 'Address must be at least 5 characters')
      .max(70, 'Address must be at most 70 characters')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const listCustomersQuerySchema = paginationQuerySchema.extend({
  has_account: optionalBooleanQuery,
});
