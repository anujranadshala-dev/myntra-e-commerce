import { describe, expect, it } from 'vitest';
import { createProduct, createUser } from '../../test/helpers.js';
import { addItem } from '../cart/cart.service.js';
import { Wishlist } from '../wishlist/wishlist.js';
import { executeTool, toolSpecs } from './tools.js';

describe('personal-data tools (bag, wishlist)', () => {
  it('are offered to the model', () => {
    expect(toolSpecs.map(t => t.name)).toEqual(expect.arrayContaining(['get_my_cart', 'get_my_wishlist']));
  });

  it('refuse guests (the model must ask them to log in instead of guessing)', async () => {
    expect((await executeTool('get_my_cart', {}, {})).result).toMatchObject({ error: 'LOGIN_REQUIRED' });
    expect((await executeTool('get_my_wishlist', {}, {})).result).toMatchObject({ error: 'LOGIN_REQUIRED' });
  });

  it("get_my_cart returns the session user's real bag with live totals, and nobody else's", async () => {
    const seller = await createUser('seller');
    const p = await createProduct(seller.user.id, {
      title: 'Linen Shirt',
      brand: 'Zylo',
      price: 1200,
      originalPrice: 2400,
      stock: 9,
    });
    const [alice, bob] = await Promise.all([createUser('user'), createUser('user')]);
    await addItem(alice.user.id, { productId: p.id, size: 'M', quantity: 2 });

    const mine = await executeTool('get_my_cart', {}, { userId: alice.user.id });
    expect(mine.result).toMatchObject({
      item_count: 2,
      items: [{ title: 'Zylo Linen Shirt', size: 'M', quantity: 2, price_inr: 1200 }],
      total_inr: 2400,
      ready_for_checkout: true,
    });
    expect(mine.ui).toMatchObject({ type: 'products', title: 'In your bag' });

    const theirs = await executeTool('get_my_cart', {}, { userId: bob.user.id });
    expect(theirs.result).toMatchObject({ item_count: 0, items: [] });
    expect(theirs.ui).toBeUndefined();
  });

  it('get_my_wishlist returns saved products', async () => {
    const seller = await createUser('seller');
    const p = await createProduct(seller.user.id, { title: 'Saved Sneakers', brand: 'Zylo' });
    const u = await createUser('user');
    await Wishlist.create({ userId: u.user._id, productIds: [p._id] });
    const out = await executeTool('get_my_wishlist', {}, { userId: u.user.id });
    expect(out.result).toMatchObject({ count: 1, products: [{ title: 'Saved Sneakers' }] });
  });
});

describe('stale personal data never reaches the model', () => {
  it('earlier bag/wishlist/order results are replaced with an "expired" marker; product searches are kept', async () => {
    const { expirePersonalData } = await import('./assistant.service.js');
    const history = [
      { role: 'user' as const, parts: [{ type: 'text' as const, text: "what's in my bag" }] },
      {
        role: 'assistant' as const,
        parts: [{ type: 'tool_call' as const, id: 'a', name: 'get_my_cart', args: {} }],
      },
      {
        role: 'tool' as const,
        parts: [{ type: 'tool_result' as const, id: 'a', name: 'get_my_cart', result: { item_count: 2 } }],
      },
      {
        role: 'tool' as const,
        parts: [{ type: 'tool_result' as const, id: 'b', name: 'search_products', result: { count: 6 } }],
      },
    ];
    const out = expirePersonalData(history);
    expect(out[2].parts[0]).toMatchObject({ name: 'get_my_cart', result: { expired: true } });
    expect(JSON.stringify(out[2])).not.toContain('item_count');
    expect(out[3].parts[0]).toMatchObject({ result: { count: 6 } });
    expect(history[2].parts[0]).toMatchObject({ result: { item_count: 2 } }); // input not mutated
  });
});
