const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers/app');
const desk = require('../services/desk');
const Lead = require('../models/Lead');
const WaMessage = require('../models/WaMessage');

const DAY = 864e5;
const NOW = Date.UTC(2026, 11, 13, 12);
const ord = (over = {}) => ({
  _id: over._id || `o${Math.random().toString(36).slice(2, 8)}`,
  orderNumber: 'ORD1', status: 'confirmed', totalPrice: 449, createdAt: new Date(NOW - 2 * 3600e3),
  paymentInfo: { method: 'Online' }, items: [{ name: 'Thekua · Jaggery & Desi Ghee (400 g)', product: 'p1' }],
  shippingAddress: { name: 'riya sharma', phone: '9123456780' }, ...over,
});

test('desk: order steps, once each, in priority order', () => {
  const cod = ord({ _id: 'cod', paymentInfo: { method: 'cod' }, shippingAddress: { name: 'Amit', phone: '9000011111' } });
  const prepaid = ord({ _id: 'pre' });
  const shipped = ord({ _id: 'shp', status: 'shipped', delhivery: { awb: 'AWB1', pickedUpAt: new Date(NOW - DAY) }, shippingAddress: { name: 'X', phone: '9000022222' } });
  const delivered = ord({ _id: 'del', status: 'delivered', deliveredAt: new Date(NOW - 2 * DAY), shippingAddress: { name: 'Y', phone: '9000033333' } });
  const old = ord({ _id: 'old', status: 'delivered', createdAt: new Date(NOW - 30 * DAY), deliveredAt: new Date(NOW - 25 * DAY), shippingAddress: { name: 'Z', phone: '9000044444' } });
  const q = desk.computeQueue({ orders: [old, delivered, shipped, prepaid, cod], now: NOW });
  assert.deepEqual(q.map((x) => `${x.refId}:${x.step}`), ['cod:order_confirm_cod', 'shp:order_shipped', 'pre:order_confirmed', 'del:order_review', 'old:order_reorder']);
  const pre = q.find((x) => x.refId === 'pre');
  assert.match(pre.text, /^Namaste Riya 🙏\n/);
  assert.match(pre.text, /preparing your Thekua \(Jaggery & Desi Ghee, 400 g\)/);
  assert.match(q.find((x) => x.refId === 'shp').text, /delhivery\.com\/track-v2\/package\/AWB1/);
  assert.match(q[0].text, /₹449, cash on delivery/);

  // Once logged, the step leaves the queue
  const messages = [{ kind: 'order', refId: 'cod', step: 'order_confirm_cod', phone: '9000011111', status: 'sent', sentAt: new Date(NOW) }];
  assert.ok(!desk.computeQueue({ orders: [cod], messages, now: NOW }).length);
});

test('desk: abandoned checkout gets 3 touches max, spaced out, and stops on reply/order', () => {
  const lead = { _id: 'L1', phone: '9811122233', items: [{ productId: 'p9', name: 'Thekua · Regular · Sugar (400 g)' }], total: 299, status: 'open', lastSeenAt: new Date(NOW - 3 * 3600e3) };
  let q = desk.computeQueue({ leads: [lead], now: NOW });
  assert.equal(q[0].step, 'lead_1');
  assert.match(q[0].text, /^Namaste 🙏\nYou left Thekua \(Regular, Sugar, 400 g\) in your cart/);
  assert.match(q[0].text, /\/product\/p9/);

  // touch 1 sent now: nothing until day 3
  const m1 = { kind: 'lead', refId: 'L1', step: 'lead_1', phone: lead.phone, status: 'sent', sentAt: new Date(NOW) };
  assert.equal(desk.computeQueue({ leads: [lead], messages: [m1], now: NOW + DAY }).length, 0);
  q = desk.computeQueue({ leads: [lead], messages: [m1], now: NOW + 3 * DAY });
  assert.equal(q[0].step, 'lead_2');
  const m2 = { ...m1, step: 'lead_2', sentAt: new Date(NOW + 3 * DAY) };
  q = desk.computeQueue({ leads: [lead], messages: [m1, m2], now: NOW + 7 * DAY });
  assert.equal(q[0].step, 'lead_3');
  assert.match(q[0].text, /code CART100/);
  const m3 = { ...m1, step: 'lead_3', sentAt: new Date(NOW + 7 * DAY) };
  assert.equal(desk.computeQueue({ leads: [lead], messages: [m1, m2, m3], now: NOW + 20 * DAY }).length, 0);

  // replied -> stop; became a customer -> stop; test numbers and cold leads skipped
  assert.equal(desk.computeQueue({ leads: [lead], messages: [{ ...m1, status: 'replied' }], now: NOW + 5 * DAY }).length, 0);
  assert.equal(desk.computeQueue({ leads: [lead], orders: [ord({ shippingAddress: { name: 'A', phone: lead.phone } })], now: NOW }).filter((x) => x.kind === 'lead').length, 0);
  assert.equal(desk.computeQueue({ leads: [{ ...lead, phone: '9000000000' }], now: NOW }).length, 0);
  assert.equal(desk.computeQueue({ leads: [{ ...lead, lastSeenAt: new Date(NOW - 40 * DAY) }], now: NOW }).length, 0);
  // legacy "contacted" by hand counts as touch 1
  assert.equal(desk.computeQueue({ leads: [{ ...lead, status: 'contacted', updatedAt: new Date(NOW - 4 * DAY), lastSeenAt: new Date(NOW - 5 * DAY) }], now: NOW })[0].step, 'lead_2');
});

test('desk: unshipped 3+ days gets a sorry + ship date instead of a plain confirmation', () => {
  const late = ord({ _id: 'late', createdAt: new Date(NOW - 5 * DAY) });
  const lateCod = ord({ _id: 'latecod', createdAt: new Date(NOW - 4 * DAY), paymentInfo: { method: 'cod' }, shippingAddress: { name: 'Amit', phone: '9000055555' } });
  const q = desk.computeQueue({ orders: [late, lateCod], codes: { shipBy: 'by Wednesday, 16 Dec' }, now: NOW });
  assert.deepEqual(q.map((x) => x.step).sort(), ['order_delayed', 'order_delayed_cod']);
  assert.match(q.find((x) => x.refId === 'late').text, /will ship by Wednesday, 16 Dec\./);
  assert.match(q.find((x) => x.refId === 'latecod').text, /reply YES/);
  assert.equal(q[0].reason.startsWith('Not shipped for'), true);
  // once the delay message is logged, no plain confirmation follows
  const messages = [{ kind: 'order', refId: 'late', step: 'order_delayed', phone: '9123456780', status: 'sent', sentAt: new Date(NOW) }];
  assert.ok(!desk.computeQueue({ orders: [late], messages, now: NOW }).length);
});

test('desk: composer fills every order or lead template for one person', () => {
  const opts = desk.composeFor({ order: ord({ status: 'shipped', delhivery: { awb: 'AWB9' } }), codes: { shipBy: 'tomorrow' } });
  assert.ok(opts.every((o) => o.key.startsWith('order_')));
  assert.match(opts.find((o) => o.key === 'order_delayed').text, /will ship tomorrow\./);
  assert.match(opts.find((o) => o.key === 'order_shipped').text, /AWB9/);
  const lopts = desk.composeFor({ lead: { phone: '9811122233', name: 'Neha', items: [{ productId: 'p1', name: 'Sattu · Roasted Chana Powder (400 g)' }] } });
  assert.deepEqual(lopts.map((o) => o.key), ['lead_1', 'lead_2', 'lead_3']);
  assert.match(lopts[0].text, /^Namaste Neha 🙏\nYou left Sattu \(Roasted Chana Powder, 400 g\)/);
});

let app;
test('desk API: admin only, log + status side effects, editable templates', async () => {
  app = await h.start();
  try {
    const { token: userToken } = await h.makeUser();
    assert.equal((await app.api('GET', '/api/desk', undefined, userToken)).status, 403);
    const { token } = await h.makeAdmin();
    const lead = await Lead.create({ phone: '9876501234', name: 'Neha', total: 449, items: [{ productId: 'p1', name: 'Thekua 400 g', quantity: 1, price: 449 }], lastSeenAt: new Date(Date.now() - 2 * 3600e3) });

    let r = await app.api('GET', '/api/desk', undefined, token);
    assert.equal(r.status, 200);
    const item = r.body.queue.find((q) => q.refId === String(lead._id));
    assert.equal(item.step, 'lead_1');
    assert.match(item.text, /^Namaste Neha 🙏/);
    assert.equal(r.body.templates.length, Object.keys(desk.DEFAULT_TEMPLATES).length);

    r = await app.api('POST', '/api/desk/log', { kind: 'lead', refId: String(lead._id), phone: '+91 98765 01234', step: 'lead_1', text: item.text }, token);
    assert.equal(r.status, 201);
    assert.equal((await Lead.findById(String(lead._id))).status, 'contacted');
    r = await app.api('GET', '/api/desk', undefined, token);
    assert.ok(!r.body.queue.some((q) => q.refId === String(lead._id)));
    assert.equal(r.body.leads.find((l) => l.phone === '9876501234').touches, 1);

    const msg = (await WaMessage.find({ phone: '9876501234' }))[0];
    assert.equal((await app.api('PUT', `/api/desk/log/${msg._id}`, { status: 'bogus' }, token)).status, 400);
    assert.equal((await app.api('PUT', `/api/desk/log/${msg._id}`, { status: 'opted_out' }, token)).status, 200);
    assert.equal((await Lead.findById(String(lead._id))).status, 'opted_out');
    assert.equal((await app.api('GET', '/api/desk/timeline/9876501234', undefined, token)).body.length, 1);

    r = await app.api('GET', `/api/desk/compose/lead/${lead._id}`, undefined, token);
    assert.equal(r.status, 200);
    assert.equal(r.body.phone, '9876501234');
    assert.equal(r.body.options.length, 3);
    assert.equal((await app.api('GET', '/api/desk/compose/order/nope', undefined, token)).status, 404);

    r = await app.api('PUT', '/api/desk/templates', { templates: { lead_3: 'Hi {name}, use {code}!', nope: 'x' }, leadCode: 'wapas50', shipBy: 'by Wednesday, 16 Dec' }, token);
    assert.equal(r.status, 200);
    // your own templates: added, shown first in the composer for the right people, editable, removable
    r = await app.api('PUT', '/api/desk/templates', { custom: [{ name: 'Holi offer', for: 'lead', text: 'Hi {name}, Holi special on {item}!' }, { name: 'Empty', text: '  ' }] }, token);
    assert.equal(r.status, 200);
    r = await app.api('GET', '/api/desk', undefined, token);
    assert.equal(r.body.custom.length, 1);
    const cid = r.body.custom[0].id;
    r = await app.api('GET', `/api/desk/compose/lead/${lead._id}`, undefined, token);
    assert.equal(r.body.options[0].key, `custom_${cid}`);
    assert.equal(r.body.options[0].label, '★ Holi offer');
    assert.equal(r.body.options[0].text, 'Hi Neha, Holi special on Thekua 400 g!');
    await app.api('PUT', '/api/desk/templates', { custom: [{ id: cid, name: 'Holi offer', for: 'order', text: 'Changed' }] }, token);
    r = await app.api('GET', `/api/desk/compose/lead/${lead._id}`, undefined, token);
    assert.ok(!r.body.options.some((o) => o.key === `custom_${cid}`)); // now for customers only

    r = await app.api('GET', '/api/desk', undefined, token);
    assert.equal(r.body.custom[0].text, 'Changed');
    assert.equal(r.body.leadCode, 'WAPAS50');
    assert.equal(r.body.shipBy, 'by Wednesday, 16 Dec');
    assert.equal(r.body.templates.find((t) => t.key === 'lead_3').text, 'Hi {name}, use {code}!');
    assert.ok(r.body.templates.find((t) => t.key === 'lead_3').edited);
    await app.api('PUT', '/api/desk/templates', { templates: { lead_3: '' } }, token); // reset to default
    r = await app.api('GET', '/api/desk', undefined, token);
    assert.equal(r.body.templates.find((t) => t.key === 'lead_3').text, desk.DEFAULT_TEMPLATES.lead_3);
  } finally {
    app.close(); setTimeout(() => process.exit(0), 50);
  }
});
