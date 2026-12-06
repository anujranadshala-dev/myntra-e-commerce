import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import {
  CreateProductBody,
  ListProductsQuery,
  ProductIdParams,
  MyProductsQuery,
  SuggestQuery,
  UpdateProductBody,
  type CreateProductInput,
  type ListProductsInput,
  type UpdateProductInput,
} from './product.schema.js';
import * as productService from './product.service.js';

export const productRouter = Router();

productRouter.get('/', validate({ query: ListProductsQuery }), async (req, res) => {
  const { items, meta } = await productService.listProducts(req.validatedQuery as ListProductsInput);
  // Public catalogue data: let browsers/CDNs cache briefly.
  res.set('Cache-Control', 'public, max-age=30');
  sendSuccess(res, items, 200, meta);
});

// /suggest and /mine must be registered before "/:id", or they would be treated as ids.
productRouter.get('/suggest', validate({ query: SuggestQuery }), async (req, res) => {
  const { q } = req.validatedQuery as { q: string };
  sendSuccess(res, await productService.suggest(q));
});

productRouter.get(
  '/mine',
  requireAuth,
  requireRole('seller', 'admin'),
  validate({ query: MyProductsQuery }),
  async (req, res) => {
    const { page, limit, q, scope } = req.validatedQuery as {
      page: number;
      limit: number;
      q?: string;
      scope?: 'all' | 'mine';
    };
    const { items, meta } = await productService.listMyProducts(req.auth!, page, limit, { q, scope });
    sendSuccess(res, items, 200, meta);
  },
);

productRouter.get('/:id', validate({ params: ProductIdParams }), async (req, res) => {
  sendSuccess(res, await productService.getProduct(String(req.params.id)));
});

productRouter.post(
  '/',
  requireAuth,
  requireRole('seller', 'admin'),
  validate({ body: CreateProductBody }),
  async (req, res) => {
    sendSuccess(
      res,
      await productService.createProduct(req.body as CreateProductInput, req.auth!.userId),
      201,
    );
  },
);

productRouter.patch(
  '/:id',
  requireAuth,
  requireRole('seller', 'admin'),
  validate({ params: ProductIdParams, body: UpdateProductBody }),
  async (req, res) => {
    sendSuccess(
      res,
      await productService.updateProduct(String(req.params.id), req.body as UpdateProductInput, req.auth!),
    );
  },
);

productRouter.delete(
  '/:id',
  requireAuth,
  requireRole('seller', 'admin'),
  validate({ params: ProductIdParams }),
  async (req, res) => {
    await productService.deleteProduct(String(req.params.id), req.auth!);
    res.status(204).end();
  },
);
