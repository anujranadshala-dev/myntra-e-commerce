import { Router } from 'express';
import { healthRouter } from './modules/health/health.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { productRouter } from './modules/products/product.routes.js';
import { cartRouter, couponRouter } from './modules/cart/cart.routes.js';
import { wishlistRouter } from './modules/wishlist/wishlist.js';
import { addressRouter } from './modules/users/address.routes.js';
import { avatarImageRouter, profileRouter } from './modules/users/profile.routes.js';
import { adminUserRouter } from './modules/users/admin-users.routes.js';
import { adminOrderRouter, orderRouter, sellerOrderRouter } from './modules/orders/order.routes.js';
import { mockGatewayRouter } from './modules/payments/payment.routes.js';
import { analyticsRouter } from './modules/analytics/analytics.routes.js';
import { assistantRouter } from './modules/assistant/assistant.routes.js';
// OpenAPI registration side effects
import './modules/auth/auth.schema.js';
import './modules/products/product.schema.js';
import './modules/cart/cart.schema.js';

/**
 * Versioned API root (/api/v1). Each feature module owns its router, schemas and docs:
 *   modules/<feature>/<feature>.routes.ts → service → model
 */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
// Before productRouter, so /products/trending isn't captured by /products/:id.
apiRouter.use(analyticsRouter);
apiRouter.use('/products', productRouter);
apiRouter.use('/cart', cartRouter);
apiRouter.use('/coupons', couponRouter);
apiRouter.use('/wishlist', wishlistRouter);
apiRouter.use('/users/me/addresses', addressRouter);
apiRouter.use('/users/me', profileRouter);
apiRouter.use('/users', avatarImageRouter);
apiRouter.use('/orders', orderRouter);
apiRouter.use('/admin/orders', adminOrderRouter);
apiRouter.use('/seller/orders', sellerOrderRouter);
apiRouter.use('/admin/users', adminUserRouter);
apiRouter.use('/payments/mock', mockGatewayRouter);
apiRouter.use('/assistant', assistantRouter);
