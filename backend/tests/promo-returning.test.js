const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers/app');
const { priceCart } = require('../services/pricing');

let app;
test.before(async () => { app = await h.start(); });
test.after(() => { app.close(); setTimeout(() => process.exit(0), 50); });

test('WAPAS50 works only for customers with a delivered order', async () => {
  const admin = await h.makeAdmin();
  const newbie = await h.makeUser();
  const regular = await h.makeUser();
  const pending = await h.makeUser();
  await h.models.Promocode.create({
    code: 'WAPAS50', name: 'Wapas', type: 'fixed', value: 50, applicableOn: 'all', minOrderValue: 449,
    userUsageLimit: 1, returningCustomersOnly: true, isActive: true, createdBy: admin.user._id,
    startDate: new Date(Date.now() - 1000), endDate: new Date(Date.now() + 86400000),
  });
  const thekua = await h.makeProduct({ price: 449, stock: 10 });
  const items = [{ productId: String(thekua._id), quantity: 1 }];
  await h.models.Order.create({
    user: regular.user._id, orderNumber: 'ORDTEST1', status: 'delivered', totalPrice: 399, itemsPrice: 449, shippingPrice: 0, taxPrice: 0,
    items: [{ product: thekua._id, name: 'T', quantity: 1, price: 449 }],
    shippingAddress: { name: 'R', phone: '9000000001', street: 'x', city: 'y', state: 'z', pincode: '800001' },
    paymentInfo: { method: 'cod' },
  });
  // Orders that are placed, booked or on the way do not count yet (COD may be refused).
  let n = 2;
  for (const status of ['confirmed', 'processing', 'shipped', 'returned', 'cancelled']) {
    await h.models.Order.create({
      user: pending.user._id, orderNumber: 'ORDTEST' + n++, status, totalPrice: 449, itemsPrice: 449, shippingPrice: 0, taxPrice: 0,
      items: [{ product: thekua._id, name: 'T', quantity: 1, price: 449 }],
      shippingAddress: { name: 'P', phone: '9000000002', street: 'x', city: 'y', state: 'z', pincode: '800001' },
      paymentInfo: { method: 'cod' },
    });
  }
  await assert.rejects(
    priceCart({ items, promocodeCode: 'WAPAS50', userId: pending.user._id }),
    (e) => e.code === 'PROMO_RETURNING_ONLY'
  );
  await assert.rejects(
    priceCart({ items, promocodeCode: 'WAPAS50', userId: newbie.user._id }),
    (e) => e.code === 'PROMO_RETURNING_ONLY'
  );
  await assert.rejects(priceCart({ items, promocodeCode: 'WAPAS50' }), (e) => e.code === 'PROMO_RETURNING_ONLY');
  const base = await priceCart({ items, userId: regular.user._id });
  const ok = await priceCart({ items, promocodeCode: 'WAPAS50', userId: regular.user._id });
  assert.equal(ok.discount, 50);
  assert.equal(ok.total, base.total - 50);
});
