import prisma from '../config/prisma.js';
import { CACHE_PROFILES } from '../config/cacheProfiles.js';
import { getRedisStatus } from '../config/redis.js';

export const getHealth = async (req, res) => {
  const redisStatus = getRedisStatus();

  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      status: 'ok',
      service: 'paint-store-backend',
      database: 'connected',
      redis: redisStatus,
      cache_profiles: {
        catalog_aside_ttl_seconds: CACHE_PROFILES.CATALOG_ASIDE.ttlSeconds,
        entity_write_through_ttl_seconds: CACHE_PROFILES.ENTITY_WRITE_THROUGH.ttlSeconds,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({
      status: 'error',
      service: 'paint-store-backend',
      database: 'disconnected',
      redis: redisStatus,
      message: error.message,
      timestamp: new Date().toISOString(),
    });
  }
};
