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

test('personal tracking link /t/:code shows the order (and its parcel partners) with no personal details', async () => {
  const { user } = await h.makeUser();
  const p = await h.makeProduct({ price: 449 });
  const base = {
    user: user._id, items: [{ product: p._id, name: 'Thekua 400 g', quantity: 1, price: 449 }],
    shippingAddress: { ...h.address, phone: '9988776655', pincode: '400054' },
    paymentInfo: { method: 'cod' }, itemsPrice: 449, shippingPrice: 0, taxPrice: 0, totalPrice: 449,
  };
  const tc = require('../services/trackcode');
  const code = tc.generate();
  assert.ok(tc.isCode(code));
  await h.models.Order.create({ ...base, orderNumber: 'ORD90000000002', status: 'processing',
    delhivery: { awb: '7777000012', state: 'Manifested', syncedAt: new Date() } });
  await h.models.Order.create({ ...base, orderNumber: 'ORD90000000001', status: 'processing', trackCode: code,
    delhivery: { awb: '7777000012', state: 'Manifested', syncedAt: new Date(), together: ['ORD90000000002'] } });

  const r = await app.api('GET', `/api/orders/t/${code}`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.orders.map((o) => o.orderNumber), ['ORD90000000001', 'ORD90000000002']);
  const json = JSON.stringify(r.body);
  assert.ok(!json.includes('9988776655') && !json.includes('MG Road') && !json.includes('Asha'), 'no name, address or phone');

  assert.equal((await app.api('GET', '/api/orders/t/zzzzzzzzzz')).status, 404, 'unknown code');
  assert.equal((await app.api('GET', '/api/orders/t/BAD!')).status, 404, 'malformed code');
});

test('admin can get or create an order tracking link; new orders get one; desk uses it', async () => {
  const { token: adminToken } = await h.makeAdmin();
  const { user } = await h.makeUser();
  const o = await h.models.Order.create({
    user: user._id, orderNumber: 'ORD90000000003', items: [], shippingAddress: { ...h.address, phone: '9000011111' },
    paymentInfo: { method: 'cod' }, itemsPrice: 0, shippingPrice: 0, taxPrice: 0, totalPrice: 0,
  });
  const r = await app.api('POST', `/api/orders/${o._id}/trackcode`, {}, adminToken);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(r.body.url, /\/t\/[a-z2-9]{10}$/);
  const again = await app.api('POST', `/api/orders/${o._id}/trackcode`, {}, adminToken);
  assert.equal(again.body.code, r.body.code, 'stable once created');
  const saved = await h.models.Order.findById(o._id);
  const desk = require('../services/desk');
  const opts = desk.composeFor({ order: saved, templates: {}, codes: {}, custom: [] });
  const shipped = opts.find((x) => x.key === 'order_shipped');
  assert.ok(shipped && shipped.text.includes(`/t/${r.body.code}`), 'desk shipped message uses our link');
  assert.equal((await app.api('POST', `/api/orders/${o._id}/trackcode`, {})).status, 401, 'admin only');
});

test('tracking link shows an India Post Speed Post number entered by hand', async () => {
  const { user } = await h.makeUser();
  const tc = require('../services/trackcode'); const code = tc.generate();
  await h.models.Order.create({
    user: user._id, orderNumber: 'ORD90000000009', items: [], status: 'shipped', trackCode: code, trackingNumber: 'EY803565564IN',
    shippingAddress: { ...h.address, phone: '9000099999' }, paymentInfo: { method: 'cod' }, itemsPrice: 449, shippingPrice: 0, taxPrice: 0, totalPrice: 449,
  });
  const r = await app.api('GET', `/api/orders/t/${code}`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const c = r.body.orders[0].courier;
  assert.equal(c.name, 'India Post Speed Post');
  assert.equal(c.trackingNumber, 'EY803565564IN');
  assert.equal(c.state, 'Booked');
});
