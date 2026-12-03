import { createClient } from 'redis';
import env from './env.js';

let redisClient = null;
let isReady = false;
let lastErrorLoggedAt = 0;

const ERROR_LOG_THROTTLE_MS = 10000;

const createRedisInstance = () => {
  const client = createClient({
    url: env.redisUrl,
    socket: {
      connectTimeout: 3000,
      reconnectStrategy: (retries) => {
        if (retries > 10) {
          return 10000;
        }
        return Math.min(retries * 500, 3000);
      },
    },
  });

  client.on('ready', () => {
    isReady = true;
    console.log(`[Redis] Connected and ready (${env.redisUrl})`);
  });

  client.on('end', () => {
    isReady = false;
    console.log('[Redis] Connection closed');
  });

  client.on('error', (error) => {
    isReady = false;
    const now = Date.now();
    if (now - lastErrorLoggedAt > ERROR_LOG_THROTTLE_MS) {
      lastErrorLoggedAt = now;
      console.warn(`[Redis] Unavailable (fail-open active): ${error.message}`);
    }
  });

  return client;
};

export const connectRedis = async () => {
  if (!env.cacheEnabled) {
    console.log('[Redis] Cache disabled via CACHE_ENABLED=false');
    return null;
  }

  if (!redisClient) {
    redisClient = createRedisInstance();
  }

  if (!redisClient.isOpen) {
    try {
      await redisClient.connect();
    } catch (error) {
      isReady = false;
      console.warn(`[Redis] Initial connection failed (fail-open active): ${error.message}`);
    }
  }

  return redisClient;
};

export const disconnectRedis = async () => {
  if (redisClient && redisClient.isOpen) {
    try {
      await redisClient.quit();
    } catch {
      await redisClient.disconnect();
    }
  }
  isReady = false;
};

export const getRedisClient = () => redisClient;

export const isRedisReady = () => Boolean(env.cacheEnabled && redisClient && isReady && redisClient.isReady);

export const getRedisStatus = () => {
  if (!env.cacheEnabled) {
    return 'disabled';
  }
  return isRedisReady() ? 'connected' : 'disconnected';
};
