import 'dotenv/config';

const requiredVars = ['DATABASE_URL', 'JWT_SECRET'];

for (const key of requiredVars) {
  if (!process.env[key] || !process.env[key].trim()) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

if (process.env.JWT_SECRET.trim().length < 16) {
  throw new Error('JWT_SECRET must be at least 16 characters long');
}

const env = Object.freeze({
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  cacheEnabled: process.env.CACHE_ENABLED !== 'false',
  cacheCatalogTtlSeconds: Number(process.env.CACHE_CATALOG_TTL_SECONDS) || 60,
  cacheEntityTtlSeconds: Number(process.env.CACHE_ENTITY_TTL_SECONDS) || 60,
  smtp: {
    host: process.env.SMTP_HOST?.trim() || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER?.trim() || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim() || '',
  },
});

export default env;
