import { z } from 'zod';
import { paginationQuerySchema } from './common.validators.js';

const POSITIONS = ['seller', 'administrator'];

export const listEmployeesQuerySchema = paginationQuerySchema.extend({
  position: z.enum(POSITIONS).optional(),
});

export const updateEmployeeSchema = z
  .object({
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
    position: z
      .enum(POSITIONS, {
        message: 'position must be either seller or administrator',
      })
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });
