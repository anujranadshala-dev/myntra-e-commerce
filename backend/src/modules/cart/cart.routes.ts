import { Router, type Request } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { AVAILABLE_COUPONS, AddItemBody, CouponBody, ItemParams, UpdateItemBody } from './cart.schema.js';
import * as cartService from './cart.service.js';

export const cartRouter = Router();
cartRouter.use(requireAuth);

const uid = (req: Request) => req.auth!.userId;
const itemId = (req: Request) => String(req.params.itemId);

// Every mutation returns the full, re-priced cart, so the client never has to re-fetch or compute totals.
cartRouter.get('/', async (req, res) => sendSuccess(res, await cartService.getCart(uid(req))));
cartRouter.delete('/', async (req, res) => sendSuccess(res, await cartService.clearCart(uid(req))));

cartRouter.post('/items', validate({ body: AddItemBody }), async (req, res) => {
  sendSuccess(res, await cartService.addItem(uid(req), req.body));
});
cartRouter.patch(
  '/items/:itemId',
  validate({ params: ItemParams, body: UpdateItemBody }),
  async (req, res) => {
    sendSuccess(res, await cartService.updateItem(uid(req), itemId(req), req.body.quantity));
  },
);
cartRouter.delete('/items/:itemId', validate({ params: ItemParams }), async (req, res) => {
  sendSuccess(res, await cartService.removeItem(uid(req), itemId(req)));
});

cartRouter.post('/coupon', validate({ body: CouponBody }), async (req, res) => {
  sendSuccess(res, await cartService.applyCoupon(uid(req), req.body.code));
});
cartRouter.delete('/coupon', async (req, res) => sendSuccess(res, await cartService.removeCoupon(uid(req))));

export const couponRouter = Router();
couponRouter.get('/', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  sendSuccess(res, AVAILABLE_COUPONS);
});
