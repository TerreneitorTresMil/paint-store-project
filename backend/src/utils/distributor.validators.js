import { z } from 'zod';
import { emptyStringToNull, paginationQuerySchema } from './common.validators.js';

const distributorBaseFields = {
  name: z
    .string({ error: 'Distributor name is required' })
    .trim()
    .min(2, 'Distributor name must be at least 2 characters')
    .max(100, 'Distributor name must be at most 100 characters'),
  RIF: z
    .string({ error: 'RIF is required' })
    .trim()
    .toUpperCase()
    .min(3, 'RIF must be at least 3 characters')
    .max(20, 'RIF must be at most 20 characters'),
  phone_number: emptyStringToNull(
    z
      .string()
      .trim()
      .min(5, 'Phone number must be at least 5 characters')
      .max(20, 'Phone number must be at most 20 characters')
      .nullable()
      .optional()
  ),
  email: emptyStringToNull(
    z
      .string()
      .trim()
      .toLowerCase()
      .email('Invalid email format')
      .max(100, 'Email must be at most 100 characters')
      .nullable()
      .optional()
  ),
  address: z
    .string({ error: 'Address is required' })
    .trim()
    .min(5, 'Address must be at least 5 characters')
    .max(70, 'Address must be at most 70 characters'),
};

export const createDistributorSchema = z.object(distributorBaseFields);

export const updateDistributorSchema = z
  .object({
    name: distributorBaseFields.name.optional(),
    RIF: distributorBaseFields.RIF.optional(),
    phone_number: distributorBaseFields.phone_number,
    email: distributorBaseFields.email,
    address: distributorBaseFields.address.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const listDistributorsQuerySchema = paginationQuerySchema;
