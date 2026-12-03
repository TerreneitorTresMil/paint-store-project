import { z } from 'zod';

export const idParamSchema = z.object({
  id: z.coerce
    .number({ message: 'ID must be a valid number' })
    .int('ID must be an integer')
    .positive('ID must be a positive integer'),
});

export const optionalBooleanQuery = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0') return false;
  }
  return value;
}, z.boolean({ message: 'Must be a boolean (true or false)' }).optional());

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});

export const emptyStringToNull = (schema) =>
  z.preprocess((value) => {
    if (typeof value === 'string' && value.trim() === '') {
      return null;
    }
    return value;
  }, schema);
