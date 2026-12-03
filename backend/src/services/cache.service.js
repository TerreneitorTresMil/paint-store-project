import { getRedisClient, isRedisReady } from '../config/redis.js';

export const CACHE_APP_PREFIX = 'paint-store';

export const normalizeQueryString = (query = {}) => {
  const entries = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .sort(([keyA], [keyB]) => keyA.localeCompare(keyB));

  if (!entries.length) {
    return 'default';
  }

  return entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
};

export const cacheKeys = Object.freeze({
  // Profile 1: catalog-aside (3 endpoints)
  brandsListPrefix: `${CACHE_APP_PREFIX}:catalog:brands:list:`,
  brandsList: (query) => `${CACHE_APP_PREFIX}:catalog:brands:list:${normalizeQueryString(query)}`,
  brandByIdPrefix: `${CACHE_APP_PREFIX}:catalog:brands:id:`,
  brandById: (id) => `${CACHE_APP_PREFIX}:catalog:brands:id:${id}`,
  productsListPrefix: `${CACHE_APP_PREFIX}:catalog:products:list:`,
  productsList: (query) =>
    `${CACHE_APP_PREFIX}:catalog:products:list:${normalizeQueryString(query)}`,

  // Profile 2: entity-write-through (2 endpoints)
  userMe: (userId) => `${CACHE_APP_PREFIX}:entity:users:me:${userId}`,
  productById: (id) => `${CACHE_APP_PREFIX}:entity:products:id:${id}`,
});

const scanKeysByPattern = async (client, pattern) => {
  const keys = [];
  for await (const chunk of client.scanIterator({ MATCH: pattern, COUNT: 100 })) {
    if (Array.isArray(chunk)) {
      keys.push(...chunk);
    } else if (typeof chunk === 'string') {
      keys.push(chunk);
    }
  }
  return keys;
};

export const getCached = async (key, { slidingTtl = false, ttlSeconds = 60 } = {}) => {
  if (!isRedisReady()) {
    return { hit: false, bypassed: true, value: null, ttl: null };
  }

  try {
    const client = getRedisClient();
    const raw = await client.get(key);

    if (raw === null) {
      return { hit: false, bypassed: false, value: null, ttl: null };
    }

    let ttl;
    if (slidingTtl) {
      await client.expire(key, ttlSeconds);
      ttl = ttlSeconds;
    } else {
      ttl = await client.ttl(key);
    }

    return {
      hit: true,
      bypassed: false,
      value: JSON.parse(raw),
      ttl,
    };
  } catch (error) {
    console.warn(`[Cache] GET failed for ${key}: ${error.message}`);
    return { hit: false, bypassed: true, value: null, ttl: null };
  }
};

export const setCached = async (key, value, ttlSeconds = 60) => {
  if (!isRedisReady()) {
    return false;
  }

  try {
    const client = getRedisClient();
    await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
    return true;
  } catch (error) {
    console.warn(`[Cache] SET failed for ${key}: ${error.message}`);
    return false;
  }
};

export const delCached = async (...keys) => {
  const validKeys = keys.filter(Boolean);
  if (!validKeys.length || !isRedisReady()) {
    return 0;
  }

  try {
    const client = getRedisClient();
    return await client.del(validKeys);
  } catch (error) {
    console.warn(`[Cache] DEL failed for ${validKeys.join(', ')}: ${error.message}`);
    return 0;
  }
};

export const invalidateByPrefix = async (...prefixes) => {
  if (!prefixes.length || !isRedisReady()) {
    return 0;
  }

  try {
    const client = getRedisClient();
    let deletedCount = 0;

    for (const prefix of prefixes) {
      const keys = await scanKeysByPattern(client, `${prefix}*`);
      if (keys.length > 0) {
        deletedCount += await client.del(keys);
      }
    }

    return deletedCount;
  } catch (error) {
    console.warn(`[Cache] Prefix invalidation failed: ${error.message}`);
    return 0;
  }
};

export const listCacheKeys = async () => {
  if (!isRedisReady()) {
    return { connected: false, count: 0, keys: [] };
  }

  try {
    const client = getRedisClient();
    const keys = await scanKeysByPattern(client, `${CACHE_APP_PREFIX}:*`);
    keys.sort();

    const details = await Promise.all(
      keys.map(async (key) => {
        const ttl = await client.ttl(key);
        const profile = key.startsWith(`${CACHE_APP_PREFIX}:catalog:`)
          ? 'catalog-aside'
          : key.startsWith(`${CACHE_APP_PREFIX}:entity:`)
            ? 'entity-write-through'
            : 'other';

        return {
          key,
          profile,
          ttl_seconds: ttl,
        };
      })
    );

    return {
      connected: true,
      count: details.length,
      keys: details,
    };
  } catch (error) {
    console.warn(`[Cache] List keys failed: ${error.message}`);
    return { connected: false, count: 0, keys: [] };
  }
};

export const flushAppCache = async () => {
  return invalidateByPrefix(`${CACHE_APP_PREFIX}:`);
};
