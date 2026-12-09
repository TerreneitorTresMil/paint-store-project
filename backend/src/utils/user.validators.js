import { z } from 'zod';
import { paginationQuerySchema } from './common.validators.js';

const USER_STATUS_VALUES = ['active', 'inactive', 'banned', 'deleted'];

export const listUsersQuerySchema = paginationQuerySchema.extend({
  user_status: z.enum(USER_STATUS_VALUES).optional(),
  role: z.string().trim().max(50).optional(),
});

export const updateUserStatusSchema = z.object({
  user_status: z.enum(USER_STATUS_VALUES, {
    message: 'user_status must be one of: active, inactive, banned, deleted',
  }),
});

export const changePasswordSchema = z
  .object({
    current_password: z
      .string({ error: 'current_password is required' })
      .min(1, 'current_password is required')
      .max(72, 'current_password must be at most 72 characters'),
    new_password: z
      .string({ error: 'new_password is required' })
      .min(8, 'new_password must be at least 8 characters')
      .max(72, 'new_password must be at most 72 characters'),
  })
  .refine((data) => data.current_password !== data.new_password, {
    message: 'new_password must be different from current_password',
    path: ['new_password'],
  });
