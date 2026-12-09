import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import brandRoutes from './brand.routes.js';
import distributorRoutes from './distributor.routes.js';
import productRoutes from './product.routes.js';
import inventoryPurchaseRoutes from './inventoryPurchase.routes.js';
import inventoryBatchRoutes from './inventoryBatch.routes.js';
import customerRoutes from './customer.routes.js';
import cartRoutes from './cart.routes.js';
import saleRoutes from './sale.routes.js';
import recipeRoutes from './recipe.routes.js';
import roleRoutes from './role.routes.js';
import userRoutes from './user.routes.js';
import employeeRoutes from './employee.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import cacheRoutes from './cache.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/brands', brandRoutes);
router.use('/distributors', distributorRoutes);
router.use('/products', productRoutes);
router.use('/inventory-purchases', inventoryPurchaseRoutes);
router.use('/inventory-batches', inventoryBatchRoutes);
router.use('/customers', customerRoutes);
router.use('/cart', cartRoutes);
router.use('/sales', saleRoutes);
router.use('/recipes', recipeRoutes);
router.use('/roles', roleRoutes);
router.use('/users', userRoutes);
router.use('/employees', employeeRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/cache', cacheRoutes);

export default router;
