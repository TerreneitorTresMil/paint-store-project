import { getCached, setCached } from '../services/cache.service.js';

/**
 * Reusable Express cache middleware supporting our two Redis cache profiles:
 * - catalog-aside (fixed TTL, invalidated on writes)
 * - entity-write-through (sliding TTL, updated directly on writes)
 */
export const cacheResponse = ({ profile, keyBuilder }) => {
  return async (req, res, next) => {
    const cacheKey = keyBuilder(req);

    const cached = await getCached(cacheKey, {
      slidingTtl: profile.slidingTtl,
      ttlSeconds: profile.ttlSeconds,
    });

    res.set('X-Cache-Profile', profile.name);
    res.set('X-Cache-Strategy', profile.strategy);
    res.set('X-Cache-Key', cacheKey);

    if (cached.bypassed) {
      res.set('X-Cache', 'BYPASS');
      return next();
    }

    if (cached.hit) {
      res.set('X-Cache', 'HIT');
      if (cached.ttl !== null && cached.ttl >= 0) {
        res.set('X-Cache-TTL', String(cached.ttl));
      }
      return res.status(200).json(cached.value);
    }

    const originalJson = res.json.bind(res);

    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        res.set('X-Cache', 'MISS');
        res.set('X-Cache-TTL', String(profile.ttlSeconds));
        void setCached(cacheKey, body, profile.ttlSeconds);
      }
      return originalJson(body);
    };

    return next();
  };
};
