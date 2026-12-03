import { z } from 'zod';
import { optionalBooleanQuery, paginationQuerySchema } from './common.validators.js';

const brandNameField = z
  .string({ error: 'Brand name is required' })
  .trim()
  .min(2, 'Brand name must be at least 2 characters')
  .max(50, 'Brand name must be at most 50 characters');

export const createBrandSchema = z.object({
  name: brandNameField,
});

export const updateBrandSchema = z.object({
  name: brandNameField,
});

export const listBrandsQuerySchema = paginationQuerySchema.extend({
  include_product_count: optionalBooleanQuery,
});
