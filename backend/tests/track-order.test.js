const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers/app');

let app;
test.before(async () => { app = await h.start(); });
test.after(() => { app.close(); setTimeout(() => process.exit(0), 50); });

test('public tracking needs phone + order number or PIN, and returns no personal details', async () => {
  const { user } = await h.makeUser();
  const p = await h.makeProduct({ price: 449 });
  const base = {
    user: user._id, items: [{ product: p._id, name: 'Thekua 400 g', quantity: 1, price: 449 }],
    shippingAddress: { ...h.address, phone: '9123456780', pincode: '226012' },
    paymentInfo: { method: 'cod' }, itemsPrice: 449, shippingPrice: 0, taxPrice: 0, totalPrice: 449,
  };
  await h.models.Order.create({ ...base, orderNumber: 'ORD11122233344', status: 'shipped',
    delhivery: { awb: '9999000011', state: 'In transit', location: 'Patna_Hub', syncedAt: new Date() } });
  await h.models.Order.create({ ...base, orderNumber: 'ORD55566677788', isTest: true });

  const ok = await app.api('POST', '/api/orders/track', { phone: '+91 91234 56780', ref: '33344' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.orders.length, 1);
  const o = ok.body.orders[0];
  assert.equal(o.orderNumber, 'ORD11122233344');
  assert.equal(o.courier.state, 'In transit');
  assert.equal(o.courier.location, 'Patna Hub');
  assert.match(o.courier.trackingUrl, /delhivery\.com\/track\/package\/9999000011/);
  const json = JSON.stringify(ok.body);
  assert.ok(!json.includes('Asha') && !json.includes('MG Road') && !json.includes('9123456780'), 'no name, address or phone');

  const byPin = await app.api('POST', '/api/orders/track', { phone: '9123456780', ref: '226012' });
  assert.equal(byPin.status, 200);
  assert.equal(byPin.body.orders.length, 1, 'test orders are hidden');

  assert.equal((await app.api('POST', '/api/orders/track', { phone: '9123456780', ref: '' })).status, 400, 'phone alone is not enough');
  assert.equal((await app.api('POST', '/api/orders/track', { phone: '9123456780', ref: '12' })).status, 400);
  assert.equal((await app.api('POST', '/api/orders/track', { phone: '9000000000', ref: '33344' })).status, 404, 'wrong phone');
  assert.equal((await app.api('POST', '/api/orders/track', { phone: '9123456780', ref: '800001' })).status, 404, 'wrong PIN');
});
