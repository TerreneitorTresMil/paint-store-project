import { z } from 'zod';
import {
  emptyStringToNull,
  paginationQuerySchema,
} from './common.validators.js';

const STATUS_VALUES = ['active', 'inactive', 'banned', 'deleted'];

export const listRolesQuerySchema = paginationQuerySchema.extend({
  rol_status: z.enum(STATUS_VALUES).optional(),
});

export const updateRoleSchema = z
  .object({
    description: emptyStringToNull(
      z
        .string()
        .trim()
        .max(150, 'Description must be at most 150 characters')
        .nullable()
        .optional()
    ),
    rol_status: z.enum(STATUS_VALUES, {
      message: 'rol_status must be one of: active, inactive, banned, deleted',
    }).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field (description or rol_status) must be provided',
  });
