import { AppError } from '../utils/appError.js';

const formatZodIssues = (error) =>
  error.issues.map((issue) => ({
    field: issue.path.join('.') || 'input',
    message: issue.message,
  }));

export const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);

  if (!result.success) {
    return next(new AppError('Validation failed', 400, formatZodIssues(result.error)));
  }

  req.body = result.data;
  return next();
};

export const validateParams = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.params);

  if (!result.success) {
    return next(new AppError('Invalid route parameters', 400, formatZodIssues(result.error)));
  }

  req.validatedParams = result.data;
  return next();
};

export const validateQuery = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.query);

  if (!result.success) {
    return next(new AppError('Invalid query parameters', 400, formatZodIssues(result.error)));
  }

  req.validatedQuery = result.data;
  return next();
};

export const validate = validateBody;
