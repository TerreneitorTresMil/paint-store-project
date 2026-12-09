import { z } from 'zod';
import {
  emptyStringToNull,
  paginationQuerySchema,
} from './common.validators.js';

export const hexColorField = z
  .string({ error: 'hex_color_id is required' })
  .trim()
  .toUpperCase()
  .regex(/^#[0-9A-F]{6}$/, 'hex_color_id must be a valid 6-digit hex color (e.g. #FF5733)');

export const colorNameField = emptyStringToNull(
  z
    .string()
    .trim()
    .min(1, 'color_name_client cannot be empty')
    .max(50, 'color_name_client must be at most 50 characters')
    .nullable()
    .optional()
);

export const recipeBaseItemSchema = z.object({
  product_id: z
    .number({ error: 'Base product_id is required' })
    .int('Base product_id must be an integer')
    .positive('Base product_id must be positive'),
  percent: z
    .number({ error: 'percent is required' })
    .finite('percent must be a finite number')
    .positive('percent must be greater than 0')
    .max(100, 'percent cannot exceed 100'),
});

export const recipeSpecSchema = z.object({
  hex_color_id: hexColorField,
  color_name_client: colorNameField,
  bases: z
    .array(recipeBaseItemSchema, { error: 'bases array is required' })
    .min(1, 'At least one base product is required'),
});

export const previewRecipeSchema = recipeSpecSchema.extend({
  product_id: z
    .number({ error: 'product_id is required' })
    .int('product_id must be an integer')
    .positive('product_id must be positive'),
  quantity: z
    .number()
    .int('quantity must be an integer')
    .positive('quantity must be at least 1')
    .optional()
    .default(1),
});

export const createRecipeSchema = recipeSpecSchema.extend({
  sale_detail_id: z
    .number({ error: 'sale_detail_id is required' })
    .int('sale_detail_id must be an integer')
    .positive('sale_detail_id must be positive'),
});

export const updateRecipeSchema = z
  .object({
    hex_color_id: hexColorField.optional(),
    color_name_client: colorNameField,
    bases: z
      .array(recipeBaseItemSchema)
      .min(1, 'At least one base product is required')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const listRecipesQuerySchema = paginationQuerySchema.extend({
  hex_color_id: z
    .string()
    .trim()
    .toUpperCase()
    .max(7)
    .optional(),
  sale_id: z.coerce.number().int().positive().optional(),
  base_product_id: z.coerce.number().int().positive().optional(),
});
