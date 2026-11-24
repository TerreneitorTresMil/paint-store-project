import prisma from '../config/prisma.js';

export const getHealth = async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      status: 'ok',
      service: 'paint-store-backend',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({
      status: 'error',
      service: 'paint-store-backend',
      database: 'disconnected',
      message: error.message,
      timestamp: new Date().toISOString(),
    });
  }
};
