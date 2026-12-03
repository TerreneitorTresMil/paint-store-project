import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import brandRoutes from './brand.routes.js';
import distributorRoutes from './distributor.routes.js';
import productRoutes from './product.routes.js';
import inventoryPurchaseRoutes from './inventoryPurchase.routes.js';
import inventoryBatchRoutes from './inventoryBatch.routes.js';
import cacheRoutes from './cache.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/brands', brandRoutes);
router.use('/distributors', distributorRoutes);
router.use('/products', productRoutes);
router.use('/inventory-purchases', inventoryPurchaseRoutes);
router.use('/inventory-batches', inventoryBatchRoutes);
router.use('/cache', cacheRoutes);

export default router;
