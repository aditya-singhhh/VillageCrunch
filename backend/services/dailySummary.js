/**
 * 9 PM daily summary email to the team (Admin > Order alerts & team emails):
 * today's orders and money, what is waiting to ship (and for how long), courier
 * movements today, and COD still to collect. Sent at most once per IST day.
 */
const Settings = require('../models/Settings');
const mails = require('./orderEmails');

const SITE = process.env.SITE_URL || 'https://villagecrunch.in';
const DAY = 24 * 60 * 60 * 1000;
const IST = 5.5 * 60 * 60 * 1000;
const istDate = (d) => new Date(new Date(d).getTime() + IST).toISOString().slice(0, 10);
const rs = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isCod = (o) => o.paymentInfo?.method === 'cod';
const first = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const ageDays = (o, now) => Math.floor((now - new Date(o.createdAt).getTime()) / DAY);

function compute(orders, now = Date.now()) {
  const today = istDate(now);
  const live = orders.filter((o) => !o.isTest);
  const placed = live.filter((o) => o.createdAt && istDate(o.createdAt) === today && o.status !== 'cancelled');
  const toShip = live.filter((o) => ['pending', 'confirmed', 'processing'].includes(o.status) && !o.delhivery?.awb && !o.shiprocket?.awb && !o.trackingNumber)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  const notPicked = live.filter((o) => o.status === 'processing' && (o.delhivery?.awb || o.shiprocket?.awb) && !o.delhivery?.pickedUpAt);
  const delivered = live.filter((o) => o.deliveredAt && istDate(o.deliveredAt) === today);
  const rto = live.filter((o) => o.delhivery?.rtoAt && istDate(o.delhivery.rtoAt) === today);
  const inTransitCod = live.filter((o) => o.status === 'shipped' && isCod(o) && !o.isPaid);
  return {
    today,
    placed,
    revenue: placed.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0),
    prepaid: placed.filter((o) => !isCod(o)).length,
    toShip,
    notPicked,
    delivered,
    rto,
    codToCollect: inTransitCod.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0),
    codCount: inTransitCod.length,
  };
}

const line = (o, now, extra = '') => `#${esc(String(o.orderNumber).slice(-5))} · ${rs(o.totalPrice)} ${isCod(o) ? 'COD' : 'paid'} · ${esc(first(o.shippingAddress?.name))}${o.shippingAddress?.city ? `, ${esc(o.shippingAddress.city)}` : ''}${extra}${now ? ` · <b style="color:${ageDays(o, now) >= 3 ? '#B4441C' : '#2B1A10'}">${ageDays(o, now)}d</b>` : ''}`;

function render(s, now = Date.now()) {
  const L = mails.layout;
  const H1 = (t) => `<h1 style="margin:0 0 14px;font-family:Georgia,serif;font-size:24px;line-height:1.25;color:#2B1A10;font-weight:normal">${t}</h1>`;
  const box = (title, inner) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0"><tr><td style="background:#FBF5EA;border-left:3px solid #C9962E;padding:12px 16px;font-size:14px;color:#2B1A10"><b>${title}</b><br>${inner}</td></tr></table>`;
  const list = (arr, fn) => (arr.length ? arr.slice(0, 15).map(fn).join('<br>') + (arr.length > 15 ? `<br>…and ${arr.length - 15} more` : '') : '<span style="color:#6b5646">None</span>');
  const date = new Date(now + IST).toUTCString().slice(0, 11);
  const body = H1(`Today at VillageCrunch · ${esc(date)}`)
    + `<p style="margin:0 0 12px">Hi team, here's how today went.</p>`
    + box(`🛒 ${s.placed.length} new order${s.placed.length === 1 ? '' : 's'} · ${rs(s.revenue)}`, s.placed.length ? `${s.prepaid} paid online · ${s.placed.length - s.prepaid} COD<br>${list(s.placed, (o) => line(o))}` : '<span style="color:#6b5646">No orders today</span>')
    + box(`📦 Waiting to ship: ${s.toShip.length}`, list(s.toShip, (o) => line(o, now)))
    + (s.notPicked.length ? box(`🚚 Booked, not picked up yet: ${s.notPicked.length}`, list(s.notPicked, (o) => line(o, now))) : '')
    + box(`✅ Delivered today: ${s.delivered.length}${s.rto.length ? ` · ↩️ RTO: ${s.rto.length}` : ''}`, list([...s.delivered, ...s.rto], (o) => line(o, 0, s.rto.includes(o) ? ' · RTO' : '')))
    + box(`💰 COD still to collect: ${rs(s.codToCollect)}`, `${s.codCount} parcel${s.codCount === 1 ? '' : 's'} on the way`)
    + `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td style="background:#B4441C;border-radius:999px"><a href="${SITE}/admin" style="display:inline-block;padding:13px 26px;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none">Open admin</a></td></tr></table>`;
  const subject = `📊 Today: ${s.placed.length} order${s.placed.length === 1 ? '' : 's'} ${rs(s.revenue)} · ${s.toShip.length} to ship${s.toShip.length && ageDays(s.toShip[0], now) >= 3 ? ` (oldest ${ageDays(s.toShip[0], now)}d)` : ''}`;
  const text = `${subject}\nDelivered today: ${s.delivered.length} · RTO: ${s.rto.length}\nCOD to collect: ${rs(s.codToCollect)}\n${SITE}/admin`;
  return { subject, html: L('Daily summary', body), text };
}

/** Send today's summary once (force: send again even if already sent today). */
async function sendDaily({ force = false, now = Date.now() } = {}) {
  const today = istDate(now);
  const st = await Settings.getSettings();
  const alerts = (st.toObject ? st.toObject() : st).alerts || {};
  if (!force && alerts.summarySentFor === today) return 'skipped:already';
  const Order = require('../models/Order');
  const orders = await Order.find({});
  const msg = render(compute(orders, now), now);
  const r = await mails.sendTeam(msg);
  if (r === 'sent') {
    st.alerts = { ...alerts, summarySentFor: today };
    await st.save();
  }
  return r;
}

module.exports = { compute, render, sendDaily, istDate };
