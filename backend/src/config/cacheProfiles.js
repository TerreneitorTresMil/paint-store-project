import env from './env.js';

export const CACHE_PROFILES = Object.freeze({
  /**
   * Configuration 1 (3 endpoints: GET /brands, GET /brands/:id, GET /products)
   * - Cache-Aside pattern with fixed TTL (automatically cleared every 60s by default)
   * - Active invalidation (DELETE keys) on POST / PATCH / DELETE
   * - Shared public scope
   */
  CATALOG_ASIDE: Object.freeze({
    name: 'catalog-aside',
    strategy: 'cache-aside-fixed-ttl',
    ttlSeconds: env.cacheCatalogTtlSeconds,
    slidingTtl: false,
    writeBehavior: 'invalidate',
    description:
      'Fixed TTL cache-aside for public catalog endpoints; expires automatically every minute and invalidates on write.',
  }),

  /**
   * Configuration 2 (2 endpoints: GET /auth/me, GET /products/:id)
   * - Write-Through pattern: PATCH updates PostgreSQL and immediately overwrites Redis
   * - Sliding TTL: each HIT refreshes expiration back to 60s (expires if idle for 1 minute)
   * - Entity / user-scoped keys
   */
  ENTITY_WRITE_THROUGH: Object.freeze({
    name: 'entity-write-through',
    strategy: 'write-through-sliding-ttl',
    ttlSeconds: env.cacheEntityTtlSeconds,
    slidingTtl: true,
    writeBehavior: 'update',
    description:
      'Write-through cache with sliding TTL for user profile and product detail; updates overwrite Redis immediately.',
  }),
});
