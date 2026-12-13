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
