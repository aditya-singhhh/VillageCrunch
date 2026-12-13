const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers/app');
const mails = require('../services/orderEmails');

let app;
const sent = [];
test.before(async () => {
  app = await h.start();
  mails.__setTransport({ sendMail: async (m) => { sent.push(m); return { messageId: 'x' }; } });
});
test.after(() => { mails.__setTransport(null); app.close(); setTimeout(() => process.exit(0), 50); });
const wait = () => new Promise((r) => setTimeout(r, 60));
const to = (addr) => sent.filter((m) => m.to === addr);

test('shipped (with tracking) and delivered emails go once each, from hello@', async () => {
  const admin = await h.makeAdmin();
  const buyer = await h.makeUser({ email: 'meera@example.com' });
  const p = await h.makeProduct({ price: 399, stock: 5 });
  const r = await app.api('POST', '/api/orders', { items: [{ product: String(p._id), quantity: 1 }], shippingAddress: h.address, paymentInfo: { method: 'cod' } }, buyer.token);
  assert.equal(r.status, 201);

  await app.api('PUT', `/api/orders/${r.body._id}/status`, { status: 'shipped' }, admin.token);
  await wait();
  assert.equal(to('meera@example.com').length, 0, 'no tracking yet: wait');

  for (let i = 0; i < 2; i += 1) {
    await app.api('PUT', `/api/orders/${r.body._id}/status`, { status: 'shipped', trackingNumber: 'EE123456789IN' }, admin.token);
    await wait();
  }
  const shipped = to('meera@example.com');
  assert.equal(shipped.length, 1);
  assert.match(shipped[0].subject, /on the way/);
  assert.equal(shipped[0].from.name, 'VillageCrunch');
  assert.match(shipped[0].html, /EE123456789IN/);
  assert.match(shipped[0].html, /Namaste Asha ji/);

  await app.api('PUT', `/api/orders/${r.body._id}/status`, { status: 'delivered' }, admin.token);
  await wait();
  const all = to('meera@example.com');
  assert.equal(all.length, 2);
  assert.match(all[1].subject, /^Delivered/);
  assert.match(all[1].html, /\/feedback/);
});

test('customers who signed up by phone get no email', async () => {
  const admin = await h.makeAdmin();
  const buyer = await h.makeUser({ email: '9876500000@phone.villagecrunch.in' });
  const p = await h.makeProduct({ price: 399, stock: 5 });
  const r = await app.api('POST', '/api/orders', { items: [{ product: String(p._id), quantity: 1 }], shippingAddress: h.address, paymentInfo: { method: 'cod' } }, buyer.token);
  const before = sent.length;
  await app.api('PUT', `/api/orders/${r.body._id}/status`, { status: 'shipped', trackingNumber: 'EE123456780IN' }, admin.token);
  await wait();
  assert.equal(sent.length, before);
});

test('contact form: sender gets a short receipt, the team gets the message with reply-to', async () => {
  const before = sent.length;
  const ok = await app.api('POST', '/api/contact', { name: 'Zain Ali', email: 'zain@example.com', phone: '9876543210', subject: 'Shipping Query', message: 'Do you ship to UAE? <b>hi</b>' });
  assert.equal(ok.status, 201);
  await wait();
  const now = sent.slice(before);
  const team = now.find((m) => m.to === 'hello@villagecrunch.in');
  const ack = now.find((m) => m.to === 'zain@example.com');
  assert.ok(team && ack);
  assert.equal(team.replyTo.address, 'zain@example.com');
  assert.match(team.text, /Do you ship to UAE/);
  assert.match(ack.html, /Hi Zain/);
  assert.match(ack.html, /Shipping Query/);
  assert.equal(ack.html.includes('Do you ship to UAE'), false, 'receipt never repeats the message text');
});

test('team emails: configurable list (admin only) gets new-order and courier updates', async () => {
  const admin = await h.makeAdmin();
  const buyer = await h.makeUser();
  assert.equal((await app.api('PUT', '/api/settings/alerts/emails', { emails: 'a@example.com' }, buyer.token)).status, 403);
  assert.equal((await app.api('PUT', '/api/settings/alerts/emails', { emails: 'not-an-email' }, admin.token)).status, 400);
  const saved = await app.api('PUT', '/api/settings/alerts/emails', { emails: 'owner@example.com, Partner@Example.com' }, admin.token);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.emails, ['owner@example.com', 'partner@example.com']);
  assert.deepEqual((await app.api('GET', '/api/settings/alerts', undefined, admin.token)).body.emails, ['owner@example.com', 'partner@example.com']);

  const before = sent.length;
  const r = await mails.teamUpdate({ orderNumber: 'ORD1', totalPrice: 449, paymentInfo: { method: 'cod' }, shippingAddress: { name: 'Asha K', city: 'Thane' }, items: [{ name: 'Thekua', quantity: 1 }], delhivery: { awb: '123', scan: 'Delivered' } }, 'delivered');
  assert.equal(r, 'sent');
  const m = sent[sent.length - 1];
  assert.equal(sent.length, before + 1);
  assert.deepEqual(m.to, ['owner@example.com', 'partner@example.com']);
  assert.match(m.subject, /Delivered: #ORD1 · ₹449 · Asha, Thane/);
  assert.match(m.text, /COD collected/);
});

test('daily summary: counts today, waiting to ship with age, sends once a day', async () => {
  const ds = require('../services/dailySummary');
  const now = Date.parse('2026-12-13T15:30:00Z'); // 9 PM IST
  const mk = (o) => ({ totalPrice: 449, paymentInfo: { method: 'cod' }, shippingAddress: { name: 'Asha K', city: 'Thane' }, items: [], ...o });
  const s = ds.compute([
    mk({ orderNumber: 'A1', status: 'confirmed', createdAt: '2026-12-13T05:00:00Z' }),
    mk({ orderNumber: 'A2', status: 'confirmed', createdAt: '2026-12-07T05:00:00Z', paymentInfo: { method: 'Online' } }),
    mk({ orderNumber: 'A3', status: 'shipped', createdAt: '2026-12-09T05:00:00Z', delhivery: { awb: '1', pickedUpAt: '2026-12-10' } }),
    mk({ orderNumber: 'A4', status: 'delivered', createdAt: '2026-12-05T05:00:00Z', deliveredAt: '2026-12-13T09:00:00Z' }),
    mk({ orderNumber: 'T', status: 'confirmed', createdAt: '2026-12-13T05:00:00Z', isTest: true }),
  ], now);
  assert.equal(s.placed.length, 1);
  assert.equal(s.revenue, 449);
  assert.deepEqual(s.toShip.map((o) => o.orderNumber), ['A2', 'A1']);
  assert.equal(s.delivered.length, 1);
  assert.equal(s.codToCollect, 449);
  const m = ds.render(s, now);
  assert.match(m.subject, /1 order ₹449 · 2 to ship \(oldest 6d\)/);

  const before = sent.length;
  assert.equal(await ds.sendDaily(), 'sent');
  assert.equal(await ds.sendDaily(), 'skipped:already');
  assert.equal(sent.length, before + 1);
});
