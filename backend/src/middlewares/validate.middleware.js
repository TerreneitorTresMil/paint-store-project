import { AppError } from '../utils/appError.js';

export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    return next(new AppError('Validation failed', 400, details));
  }

  req.body = result.data;
  return next();
};
