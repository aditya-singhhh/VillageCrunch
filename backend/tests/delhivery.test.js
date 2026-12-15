const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers/app');
const dl = require('../services/delhivery');

let app;
const calls = [];
const trackFor = {};
const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
test.before(async () => {
  app = await h.start();
  dl.__setSender(async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', body: opts.body, auth: opts.headers?.Authorization });
    if (opts.headers?.Authorization !== 'Token goodtoken1234567890abcdef') return json(401, { detail: 'Invalid token' });
    if (url.includes('/c/api/pin-codes/json/')) return json(200, { delivery_codes: [{ postal_code: { pin: 800001, cod: 'Y', pre_paid: 'Y', city: 'Patna', state_code: 'BR' } }] });
    if (url.includes('/api/kinko/v1/invoice/charges/')) return json(200, [{ total_amount: 67.26 }]);
    if (url.endsWith('/api/cmu/create.json')) return json(200, { success: true, packages: [{ waybill: '1234567890123', status: 'Success', remarks: [] }] });
    if (url.endsWith('/fm/request/new/')) return json(200, { pickup_id: 99 });
    if (url.includes('/api/p/packing_slip')) return json(200, { packages: [{ pdf_download_link: 'https://dl.example/label.pdf' }] });
    if (url.endsWith('/api/p/edit')) return json(200, { status: true });
    if (url.includes('/api/v1/packages/json/')) {
      const awbs = decodeURIComponent(url.split('waybill=')[1]).split(',');
      return json(200, { ShipmentData: awbs.filter((a) => trackFor[a]).map((a) => ({ Shipment: { AWB: a, ...trackFor[a] } })) });
    }
    return json(404, { error: 'unexpected ' + url });
  });
});
test.after(() => { app.close(); setTimeout(() => process.exit(0), 50); });

test('connect: admin only, bad token rejected, token never returned', async () => {
  const admin = await h.makeAdmin();
  const buyer = await h.makeUser();
  assert.equal((await app.api('PUT', '/api/settings/delhivery', { token: 'goodtoken1234567890abcdef' }, buyer.token)).status, 403);
  const bad = await app.api('PUT', '/api/settings/delhivery', { token: 'wrongtoken1234567890abcd' }, admin.token);
  assert.equal(bad.status, 400);
  assert.match(bad.body.message, /token/i);
  const ok = await app.api('PUT', '/api/settings/delhivery', { token: 'goodtoken1234567890abcdef', pickupPincode: '811211' }, admin.token);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.configured, true);
  for (const r of [ok, await app.api('GET', '/api/settings/delhivery', undefined, admin.token), await app.api('GET', '/api/settings', undefined, admin.token)]) {
    assert.equal(JSON.stringify(r.body).includes('goodtoken'), false, 'token never returned');
  }
});

test('quote, book (AWB + pickup + label, awaiting pickup, not shipped), cancel and re-book with a new order id', async () => {
  const admin = await h.makeAdmin();
  const buyer = await h.makeUser();
  const p = await h.makeProduct({ price: 499, stock: 5 });
  const placed = await app.api('POST', '/api/orders', { items: [{ product: String(p._id), quantity: 1 }], shippingAddress: h.address, paymentInfo: { method: 'cod' } }, buyer.token);
  assert.equal(placed.status, 201, JSON.stringify(placed.body));
  const id = placed.body._id;

  assert.equal((await app.api('GET', `/api/orders/${id}/delhivery/quote`, undefined, buyer.token)).status, 403);
  const q = await app.api('GET', `/api/orders/${id}/delhivery/quote`, undefined, admin.token);
  assert.equal(q.status, 200, JSON.stringify(q.body));
  assert.equal(q.body.ok, true);
  assert.equal(q.body.rate, 67);
  assert.match(calls.find((c) => c.url.includes('charges')).url, /pt=COD/);

  const b = await app.api('POST', `/api/orders/${id}/delhivery/book`, {}, admin.token);
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal(b.body.status, 'processing', 'booked is not shipped');
  assert.equal(b.body.delhivery.state, 'Awaiting pickup');
  assert.equal(b.body.trackingNumber, '1234567890123');
  assert.equal(b.body.delhivery.pickupRequested, true);
  assert.match(b.body.delhivery.labelUrl, /label\.pdf$/);
  assert.equal(b.body.trackingUrl, 'https://www.delhivery.com/track-v2/package/1234567890123');
  const sent = JSON.parse(new URLSearchParams(calls.filter((c) => c.url.endsWith('/api/cmu/create.json')).pop().body).get('data'));
  const s = sent.shipments[0];
  assert.equal(s.payment_mode, 'COD');
  assert.equal(s.cod_amount, String(Math.round(placed.body.totalPrice)));
  assert.equal(s.order, placed.body.orderNumber);
  assert.equal(s.phone, '9876543210');
  assert.equal(sent.pickup_location.name, 'VILLAGECRUNCH B2C');

  const again = await app.api('POST', `/api/orders/${id}/delhivery/book`, {}, admin.token);
  assert.equal(again.body.trackingNumber, '1234567890123');
  assert.equal(calls.filter((c) => c.url.endsWith('/api/cmu/create.json')).length, 1, 'already booked: no second shipment');

  const c = await app.api('POST', `/api/orders/${id}/delhivery/cancel`, {}, admin.token);
  assert.equal(c.status, 200, JSON.stringify(c.body));
  assert.equal(c.body.status, 'processing');
  assert.equal(c.body.trackingNumber, '');
  const b2 = await app.api('POST', `/api/orders/${id}/delhivery/book`, {}, admin.token);
  assert.equal(b2.body.status, 'processing');
  const sent2 = JSON.parse(new URLSearchParams(calls.filter((x) => x.url.endsWith('/api/cmu/create.json')).pop().body).get('data'));
  assert.equal(sent2.shipments[0].order, `${placed.body.orderNumber}-D2`);
});

test('Express mode and another pickup address are passed to Delhivery', async () => {
  const admin = await h.makeAdmin();
  const buyer = await h.makeUser();
  const p = await h.makeProduct({ price: 499, stock: 5 });
  const placed = await app.api('POST', '/api/orders', { items: [{ product: String(p._id), quantity: 1 }], shippingAddress: h.address, paymentInfo: { method: 'cod' } }, buyer.token);
  const id = placed.body._id;
  const q = await app.api('GET', `/api/orders/${id}/delhivery/quote?pickupLocation=Patna%20Home&pickupPincode=800001`, undefined, admin.token);
  assert.deepEqual(q.body.options.map((o) => o.mode), ['Surface', 'Express']);
  assert.equal(q.body.pickupLocation, 'Patna Home');
  assert.match(calls.filter((c) => c.url.includes('charges') && c.url.includes('md=E')).pop().url, /o_pin=800001/);
  const b = await app.api('POST', `/api/orders/${id}/delhivery/book`, { mode: 'Express', pickup: { location: 'Patna Home', pincode: '800001' } }, admin.token);
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal(b.body.delhivery.mode, 'Express');
  const sent = JSON.parse(new URLSearchParams(calls.filter((c) => c.url.endsWith('/api/cmu/create.json')).pop().body).get('data'));
  assert.equal(sent.shipments[0].shipping_mode, 'Express');
  assert.equal(sent.pickup_location.name, 'Patna Home');
  assert.equal(JSON.parse(calls.filter((c) => c.url.endsWith('/fm/request/new/')).pop().body).pickup_location, 'Patna Home');
});

test('two orders from the same customer go in one parcel: one AWB, COD adds up, cancel frees both', async () => {
  const Order = require('../models/Order');
  const admin = await h.makeAdmin();
  const buyer = await h.makeUser();
  const p = await h.makeProduct({ price: 449, stock: 10 });
  const place = async (q) => (await app.api('POST', '/api/orders', { items: [{ product: String(p._id), quantity: q }], shippingAddress: h.address, paymentInfo: { method: 'cod' } }, buyer.token)).body;
  const a = await place(2); const b = await place(1);
  const r = await app.api('POST', `/api/orders/${a._id}/delhivery/book`, { together: [b._id], parcel: { weight: 1.4, height: 17 } }, admin.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const sent = JSON.parse(new URLSearchParams(calls.filter((c) => c.url.endsWith('/api/cmu/create.json')).pop().body).get('data')).shipments[0];
  assert.equal(sent.cod_amount, String(Math.round(a.totalPrice) + Math.round(b.totalPrice)));
  assert.equal(sent.quantity, '3');
  assert.equal(sent.order, `${a.orderNumber}-C2`);
  assert.equal(sent.weight, '1400');
  const bb = await Order.findById(b._id);
  assert.equal(bb.delhivery.awb, r.body.delhivery.awb);
  assert.equal(bb.status, 'processing');
  assert.deepEqual([...bb.delhivery.together], [a.orderNumber]);

  // a different customer can't share the parcel
  const other = await h.makeUser();
  const c = (await app.api('POST', '/api/orders', { items: [{ product: String(p._id), quantity: 1 }], shippingAddress: { ...h.address, phone: '9123400000' }, paymentInfo: { method: 'cod' } }, other.token)).body;
  const d = (await app.api('POST', '/api/orders', { items: [{ product: String(p._id), quantity: 1 }], shippingAddress: h.address, paymentInfo: { method: 'cod' } }, buyer.token)).body;
  const bad = await app.api('POST', `/api/orders/${d._id}/delhivery/book`, { together: [c._id] }, admin.token);
  assert.equal(bad.status, 400);
  assert.match(bad.body.message, /different customer/);

  const x = await app.api('POST', `/api/orders/${a._id}/delhivery/cancel`, {}, admin.token);
  assert.equal(x.status, 200, JSON.stringify(x.body));
  assert.ok(!(await Order.findById(b._id)).delhivery.awb, 'the partner order is free to book again');
});

test('tracking sync: picked up -> shipped, delivered (COD paid), RTO -> returned; never touches cancelled', async () => {
  const Order = require('../models/Order');
  const admin = await h.makeAdmin();
  const buyer = await h.makeUser();
  const p = await h.makeProduct({ price: 499, stock: 10 });
  const place = async () => (await app.api('POST', '/api/orders', { items: [{ product: String(p._id), quantity: 1 }], shippingAddress: h.address, paymentInfo: { method: 'cod' } }, buyer.token)).body._id;
  const ids = [await place(), await place(), await place()];
  const awbs = ['9000000000001', '9000000000002', '9000000000003'];
  for (let i = 0; i < 3; i++) {
    const o = await Order.findById(ids[i]);
    o.delhivery = { awb: awbs[i] }; o.trackingNumber = awbs[i]; o.status = i === 2 ? 'shipped' : 'processing';
    await o.save();
  }
  trackFor[awbs[0]] = { Status: { Status: 'In Transit', StatusType: 'UD', StatusLocation: 'Patna_Hub', StatusDateTime: '2026-12-06T10:00:00' }, PickUpDate: '2026-12-05T18:00:00' };
  trackFor[awbs[1]] = { Status: { Status: 'Delivered', StatusType: 'DL', StatusDateTime: '2026-12-06T14:00:00' } };
  trackFor[awbs[2]] = { Status: { Status: 'In Transit', StatusType: 'RT', StatusDateTime: '2026-12-06T09:00:00' } };

  const buyerSync = await app.api('POST', '/api/orders/delhivery/sync', {}, buyer.token);
  assert.equal(buyerSync.status, 403);
  const r = await app.api('POST', '/api/orders/delhivery/sync', {}, admin.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.changed >= 3);

  const [a, b, c] = await Promise.all(ids.map((id) => Order.findById(id)));
  assert.equal(a.status, 'shipped'); assert.equal(a.delhivery.state, 'In transit'); assert.equal(a.delhivery.location, 'Patna_Hub');
  assert.equal(b.status, 'delivered'); assert.equal(b.isDelivered, true); assert.equal(b.isPaid, true, 'COD cash collected');
  assert.equal(c.status, 'returned'); assert.equal(c.delhivery.state, 'Returning to us (RTO)');

  // Not picked up yet: a wrongly "shipped" order goes back to processing
  trackFor[awbs[0]] = { Status: { Status: 'Manifested', StatusType: 'UD' } };
  a.status = 'shipped'; await a.save();
  const t = await app.api('POST', `/api/orders/${ids[0]}/delhivery/track`, {}, admin.token);
  assert.equal(t.status, 200, JSON.stringify(t.body));
  assert.equal(t.body.status, 'processing');
  assert.equal(t.body.delhivery.state, 'Awaiting pickup');

  // Final orders are left alone
  b.status = 'cancelled'; await b.save();
  trackFor[awbs[1]] = { Status: { Status: 'In Transit', StatusType: 'UD' } };
  await app.api('POST', '/api/orders/delhivery/sync', {}, admin.token);
  assert.equal((await Order.findById(ids[1])).status, 'cancelled');

  // Public tick answers without detail
  const tick = await app.api('POST', '/api/orders/delhivery/sync-tick', {});
  assert.deepEqual(tick.body, { ok: true });
});

test('readStatus maps Delhivery statuses', () => {
  assert.equal(dl.readStatus('Delivered', 'DL').status, 'delivered');
  assert.equal(dl.readStatus('RTO', 'DL').status, 'returned');
  assert.equal(dl.readStatus('Dispatched', 'UD').state, 'Out for delivery');
  assert.equal(dl.readStatus('Not Picked', 'UD').status, 'processing');
  assert.equal(dl.readStatus('Canceled', 'CN').state, 'Booking cancelled');
});
