import { z } from 'zod';

export const dashboardSummaryQuerySchema = z.object({
  low_stock_threshold: z.coerce
    .number()
    .int('low_stock_threshold must be an integer')
    .min(0, 'low_stock_threshold cannot be negative')
    .max(1000, 'low_stock_threshold must be at most 1000')
    .default(5),
});
