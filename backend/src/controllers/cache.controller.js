import { CACHE_PROFILES } from '../config/cacheProfiles.js';
import { getRedisStatus } from '../config/redis.js';
import { flushAppCache, listCacheKeys } from '../services/cache.service.js';

export const getKeys = async (req, res, next) => {
  try {
    const snapshot = await listCacheKeys();
    return res.status(200).json({
      status: 'ok',
      data: {
        redis_status: getRedisStatus(),
        profiles: {
          catalog_aside: CACHE_PROFILES.CATALOG_ASIDE,
          entity_write_through: CACHE_PROFILES.ENTITY_WRITE_THROUGH,
        },
        ...snapshot,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const flush = async (req, res, next) => {
  try {
    const deleted = await flushAppCache();
    return res.status(200).json({
      status: 'ok',
      message: 'Application cache cleared successfully',
      data: {
        redis_status: getRedisStatus(),
        deleted_keys: deleted,
      },
    });
  } catch (error) {
    return next(error);
  }
};
