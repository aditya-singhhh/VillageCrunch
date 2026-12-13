/**
 * WhatsApp Desk (admin only).
 *  GET  /api/desk               queue of messages due today + customers + leads + recent log + templates
 *  POST /api/desk/log           record a message the team just sent (or skipped) from the business number
 *  PUT  /api/desk/log/:id       { status: replied | confirmed | reviewed | no_reply | wrong_number | opted_out }
 *  GET  /api/desk/timeline/:phone  every message sent to one number, newest first
 *  PUT  /api/desk/templates     { templates: { key: text }, leadCode }
 */
const express = require('express');
const router = express.Router();
const { protect, admin } = require('../middleware/auth');
const Order = require('../models/Order');
const Lead = require('../models/Lead');
const Settings = require('../models/Settings');
const WaMessage = require('../models/WaMessage');
const desk = require('../services/desk');

const STATUSES = ['sent', 'skipped', 'replied', 'confirmed', 'reviewed', 'no_reply', 'wrong_number', 'opted_out'];
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const at = (d) => (d ? new Date(d).getTime() : 0);

async function config() {
  const s = await Settings.getSettings();
  const d = (s.toObject && s.toObject().desk) || {};
  const templates = {};
  for (const t of d.templates || []) if (t && desk.DEFAULT_TEMPLATES[t.key] && t.text) templates[t.key] = t.text;
  const custom = (d.custom || []).filter((c) => c && c.id && c.text).map((c) => ({ id: c.id, name: c.name, for: c.for, text: c.text }));
  return { templates, custom, codes: { leadCode: d.leadCode || desk.DEFAULT_CODES.leadCode, shipBy: d.shipBy || desk.DEFAULT_CODES.shipBy } };
}

router.use(protect, admin);

router.get('/', async (req, res) => {
  const [orders, leads, messages, cfg] = await Promise.all([Order.find({}), Lead.find({}), WaMessage.find({}), config()]);
  const queue = desk.computeQueue({ orders, leads, messages, templates: cfg.templates, codes: cfg.codes });

  const customerPhones = new Set(orders.map((o) => desk.ten(o.shippingAddress && o.shippingAddress.phone)));
  const leadRows = leads
    .filter((l) => !customerPhones.has(desk.ten(l.phone)) || l.converted)
    .map((l) => {
      const sent = messages.filter((m) => m.kind === 'lead' && String(m.refId) === String(l._id) && /^lead_/.test(m.step || ''));
      const last = sent.sort((a, b) => at(b.sentAt) - at(a.sentAt))[0];
      return {
        _id: l._id, phone: l.phone, name: l.name || '', items: l.items || [], total: l.total || 0, source: l.source || '',
        status: l.status, converted: !!l.converted, lastSeenAt: l.lastSeenAt || l.createdAt,
        touches: sent.filter((m) => m.status !== 'skipped').length, lastStatus: last ? last.status : '',
      };
    })
    .sort((a, b) => at(b.lastSeenAt) - at(a.lastSeenAt));

  const log = [...messages].sort((a, b) => at(b.sentAt) - at(a.sentAt)).slice(0, 300);
  res.json({
    queue,
    customers: desk.summarizeCustomers(orders, messages),
    leads: leadRows,
    log,
    templates: Object.keys(desk.DEFAULT_TEMPLATES).map((key) => ({
      key, label: desk.TEMPLATE_LABELS[key], text: cfg.templates[key] || desk.DEFAULT_TEMPLATES[key], edited: !!cfg.templates[key],
    })),
    leadCode: cfg.codes.leadCode,
    shipBy: cfg.codes.shipBy,
    custom: cfg.custom,
  });
});

router.post('/log', async (req, res) => {
  const b = req.body || {};
  const phone = desk.ten(b.phone);
  const kind = ['lead', 'order', 'customer'].includes(b.kind) ? b.kind : null;
  if (!/^[6-9]\d{9}$/.test(phone) || !kind) return res.status(400).json({ message: 'Phone and kind are required' });
  const status = b.status === 'skipped' ? 'skipped' : 'sent';
  const msg = await WaMessage.create({
    phone, kind, refId: clean(b.refId, 40), step: clean(b.step, 40), text: clean(b.text, 2000), status, sentAt: new Date(),
  });
  if (kind === 'lead' && b.refId) {
    const lead = await Lead.findById(String(b.refId)).catch(() => null);
    if (lead && lead.status === 'open') { lead.status = 'contacted'; await lead.save(); }
  }
  res.status(201).json(msg);
});

router.put('/log/:id', async (req, res) => {
  const status = req.body && req.body.status;
  if (!STATUSES.includes(status)) return res.status(400).json({ message: 'Unknown status' });
  const msg = await WaMessage.findById(req.params.id).catch(() => null);
  if (!msg) return res.status(404).json({ message: 'Not found' });
  msg.status = status;
  await msg.save();
  // Side effects that keep the rest of Admin in step
  if (msg.kind === 'lead' && ['opted_out', 'wrong_number'].includes(status)) {
    const lead = await Lead.findById(String(msg.refId)).catch(() => null);
    if (lead && !lead.converted) { lead.status = 'opted_out'; await lead.save(); }
  }
  if (msg.kind === 'order' && status === 'confirmed') {
    const order = await Order.findById(String(msg.refId)).catch(() => null);
    if (order && order.paymentInfo && order.paymentInfo.method === 'cod' && !order.codVerified) { order.codVerified = true; await order.save(); }
  }
  res.json(msg);
});

// Every template filled in for one order or lead (the "Message" composer).
router.get('/compose/:kind/:refId', async (req, res) => {
  const { kind, refId } = req.params;
  const cfg = await config();
  if (kind === 'order') {
    const order = await Order.findById(refId).catch(() => null);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const a = order.shippingAddress || {};
    return res.json({ kind, refId, phone: desk.ten(a.phone), name: a.name || '', options: desk.composeFor({ order, templates: cfg.templates, codes: cfg.codes, custom: cfg.custom }) });
  }
  if (kind === 'lead') {
    const lead = await Lead.findById(refId).catch(() => null);
    if (!lead) return res.status(404).json({ message: 'Lead not found' });
    return res.json({ kind, refId, phone: desk.ten(lead.phone), name: lead.name || '', options: desk.composeFor({ lead, templates: cfg.templates, codes: cfg.codes, custom: cfg.custom }) });
  }
  res.status(400).json({ message: 'kind must be order or lead' });
});

router.get('/timeline/:phone', async (req, res) => {
  const phone = desk.ten(req.params.phone);
  if (!phone) return res.status(400).json({ message: 'Phone required' });
  const rows = await WaMessage.find({ phone });
  res.json(rows.sort((a, b) => at(b.sentAt) - at(a.sentAt)));
});

router.put('/templates', async (req, res) => {
  const b = req.body || {};
  const s = await Settings.getSettings();
  const cur = (s.toObject && s.toObject().desk) || {};
  const map = {};
  for (const t of cur.templates || []) if (t && t.key) map[t.key] = t.text;
  for (const [key, text] of Object.entries(b.templates || {})) {
    if (!desk.DEFAULT_TEMPLATES[key]) continue;
    const t = clean(text, 1500);
    if (!t || t === desk.DEFAULT_TEMPLATES[key]) delete map[key]; // empty or default = use the default
    else map[key] = t;
  }
  const leadCode = b.leadCode === undefined ? cur.leadCode : clean(String(b.leadCode), 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const shipBy = b.shipBy === undefined ? cur.shipBy : clean(String(b.shipBy), 60);
  let custom = (cur.custom || []).map((c) => ({ id: c.id, name: c.name, for: c.for, text: c.text }));
  if (Array.isArray(b.custom)) {
    custom = b.custom.slice(0, 30).map((c, i) => ({
      id: clean(String((c && c.id) || ''), 24).replace(/[^a-z0-9]/gi, '') || `${Date.now().toString(36)}${i}`,
      name: clean(c && c.name, 60) || 'My template',
      for: ['order', 'lead', 'any'].includes(c && c.for) ? c.for : 'any',
      text: clean(c && c.text, 1500),
    })).filter((c) => c.text);
  }
  s.desk = { templates: Object.entries(map).map(([key, text]) => ({ key, text })), leadCode: leadCode || undefined, shipBy: shipBy || undefined, custom };
  await s.save();
  res.json({ ok: true });
});

module.exports = router;
