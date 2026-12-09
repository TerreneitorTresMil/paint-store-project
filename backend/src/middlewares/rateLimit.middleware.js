import rateLimit from 'express-rate-limit';
import env from '../config/env.js';

const createLimiter = ({ windowMs, max, message, skip }) =>
  rateLimit({
    windowMs,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req, res) => {
      if (!env.rateLimit.enabled) return true;
      return typeof skip === 'function' ? skip(req, res) : false;
    },
    handler: (req, res, next, options) => {
      const retryAfterSeconds = Math.ceil(options.windowMs / 1000);
      res.status(options.statusCode).json({
        status: 'error',
        message,
        retryAfterSeconds,
      });
    },
  });

/**
 * General API rate limiter: 100 requests/minute per IP.
 * Skips /api/health so uptime monitors and Render health checks are never throttled.
 */
export const apiLimiter = createLimiter({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.apiMax,
  message: 'Too many requests from this IP. Please try again in a minute.',
  skip: (req) => req.path === '/health' || req.path === '/health/',
});

/**
 * Stricter limiter for login, registration, and password changes: 10 requests/minute per IP.
 */
export const authLimiter = createLimiter({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.authMax,
  message: 'Too many authentication attempts. Please wait a minute and try again.',
});

/**
 * Strictest limiter for password recovery emails: 3 requests/minute per IP.
 */
export const recoveryLimiter = createLimiter({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.recoveryMax,
  message: 'Too many password recovery requests. Please wait a minute and try again.',
});
