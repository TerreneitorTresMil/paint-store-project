import { AppError } from '../utils/appError.js';

export const notFoundHandler = (req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

export const errorHandler = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      status: 'error',
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err?.name === 'TokenExpiredError') {
    return res.status(401).json({
      status: 'error',
      message: 'Authentication token has expired',
    });
  }

  if (err?.name === 'JsonWebTokenError') {
    return res.status(401).json({
      status: 'error',
      message: 'Invalid authentication token',
    });
  }

  if (err?.code === 'P2002') {
    const target = Array.isArray(err.meta?.target)
      ? err.meta.target.join(', ')
      : err.meta?.target || 'unique field';
    return res.status(409).json({
      status: 'error',
      message: `A record with this ${target} already exists`,
    });
  }

  if (err?.code === 'P2003') {
    return res.status(409).json({
      status: 'error',
      message: 'Operation blocked by a related record constraint',
    });
  }

  if (err?.code === 'P2025') {
    return res.status(404).json({
      status: 'error',
      message: 'Requested record was not found',
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid JSON payload',
    });
  }

  console.error('[Error]', err);
  const statusCode = err.statusCode || 500;
  const isProd = process.env.NODE_ENV === 'production';

  return res.status(statusCode).json({
    status: 'error',
    message: isProd && statusCode === 500 ? 'Internal Server Error' : err.message || 'Internal Server Error',
  });
};
