import env from './config/env.js';
import app from './app.js';
import prisma from './config/prisma.js';
import { connectRedis, disconnectRedis } from './config/redis.js';

await connectRedis();

const server = app.listen(env.port, () => {
  console.log(`Server running on http://localhost:${env.port}`);
});

const shutdown = async () => {
  console.log('Shutting down server...');
  server.close(async () => {
    await disconnectRedis();
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
