import { Router } from 'express';
import { healthRouter } from './modules/health/health.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { productRouter } from './modules/products/product.routes.js';
import './modules/auth/auth.schema.js'; // OpenAPI registration
import './modules/products/product.schema.js';

/**
 * Versioned API root (/api/v1). Each feature module owns its router, schemas and docs:
 *   modules/<feature>/<feature>.routes.ts → controller → service → model
 */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/products', productRouter);
