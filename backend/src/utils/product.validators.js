import { z } from 'zod';
import {
  emptyStringToNull,
  optionalBooleanQuery,
  paginationQuerySchema,
} from './common.validators.js';
import {
  normalizeVolumeMeasurement,
  VALID_VOLUME_MEASUREMENTS,
} from './inventory.utils.js';

const PRODUCT_TYPES = ['painting', 'tool', 'base'];

const measurementField = z.preprocess((value) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const normalized = normalizeVolumeMeasurement(value);
  return normalized === undefined ? value : normalized;
}, z.enum(VALID_VOLUME_MEASUREMENTS, {
  message:
    'Measurement must be one of: quarter_gallon (1/4 gallon), one_gallon (1 gallon), two_gallons (2 gallons), four_gallons (4 gallons)',
}).nullable().optional());

const productTypeField = emptyStringToNull(
  z
    .enum(PRODUCT_TYPES, {
      message: 'Type must be one of: painting, tool, base',
    })
    .nullable()
    .optional()
);

const barCodeField = emptyStringToNull(
  z
    .string()
    .trim()
    .min(1, 'Bar code cannot be empty')
    .max(50, 'Bar code must be at most 50 characters')
    .nullable()
    .optional()
);

const positivePriceField = z
  .number({ error: 'Selling price is required' })
  .finite('Selling price must be a finite number')
  .positive('Selling price must be greater than 0');

export const createProductSchema = z.object({
  bar_code: barCodeField,
  name: z
    .string({ error: 'Product name is required' })
    .trim()
    .min(2, 'Product name must be at least 2 characters')
    .max(100, 'Product name must be at most 100 characters'),
  brand_id: z
    .number({ error: 'brand_id must be a number' })
    .int('brand_id must be an integer')
    .positive('brand_id must be positive')
    .nullable()
    .optional(),
  type: productTypeField,
  measurement: measurementField,
  current_selling_price: positivePriceField,
});

export const updateProductSchema = z
  .object({
    bar_code: barCodeField,
    name: z
      .string()
      .trim()
      .min(2, 'Product name must be at least 2 characters')
      .max(100, 'Product name must be at most 100 characters')
      .optional(),
    brand_id: z
      .number()
      .int('brand_id must be an integer')
      .positive('brand_id must be positive')
      .nullable()
      .optional(),
    type: productTypeField,
    measurement: measurementField,
    current_selling_price: positivePriceField.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateSaleStockSchema = z.object({
  sale_stock: z
    .number({ error: 'sale_stock is required' })
    .int('sale_stock must be an integer')
    .min(0, 'sale_stock cannot be negative'),
});

export const barcodeParamSchema = z.object({
  bar_code: z
    .string({ error: 'bar_code is required' })
    .trim()
    .min(1, 'bar_code cannot be empty')
    .max(50, 'bar_code must be at most 50 characters'),
});

export const listProductsQuerySchema = paginationQuerySchema
  .extend({
    brand_id: z.coerce.number().int().positive().optional(),
    type: z.enum(PRODUCT_TYPES).optional(),
    measurement: z.preprocess((value) => {
      if (value === undefined || value === '') return undefined;
      const normalized = normalizeVolumeMeasurement(value);
      return normalized === undefined ? value : normalized;
    }, z.enum(VALID_VOLUME_MEASUREMENTS).optional()),
    in_stock_only: optionalBooleanQuery,
    min_price: z.coerce.number().nonnegative().optional(),
    max_price: z.coerce.number().nonnegative().optional(),
    sort_by: z
      .enum(['name', 'current_selling_price', 'sale_stock', 'created_at'])
      .default('created_at'),
    sort_order: z.enum(['asc', 'desc']).default('desc'),
  })
  .refine(
    (data) =>
      data.min_price === undefined ||
      data.max_price === undefined ||
      data.min_price <= data.max_price,
    {
      message: 'min_price cannot be greater than max_price',
      path: ['min_price'],
    }
  );
