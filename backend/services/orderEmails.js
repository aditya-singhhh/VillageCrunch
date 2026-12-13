/**
 * Order update emails ("shipped" with tracking, "delivered" with a review ask),
 * sent from VillageCrunch <hello@villagecrunch.in> when the customer has a real email.
 *
 * Each goes at most once per order (order.notified.emailShipped / emailDelivered).
 * Never throws: emails must not affect orders. Skips quietly when email is not set up
 * (EMAIL_USER + EMAIL_PASSWORD / EMAIL_APP_PASSWORD) or the customer signed up by phone.
 */
const SITE = process.env.SITE_URL || 'https://villagecrunch.in';
const WHATSAPP = '+91 62030 09518';

let transportOverride = null;
const __setTransport = (t) => { transportOverride = t; };

function getTransport() {
  if (transportOverride) return transportOverride;
  if (process.env.NODE_ENV === 'test') return null;
  if (!process.env.EMAIL_USER || !(process.env.EMAIL_PASSWORD || process.env.EMAIL_APP_PASSWORD)) return null;
  return require('../config/email').createTransporter();
}

const PLACEHOLDER = /@(phone|guest)\.villagecrunch\.in$|@guest\./i;
const realEmail = (e) => (typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !PLACEHOLDER.test(e) ? e : null);

async function customerEmail(order) {
  const direct = realEmail(order.email) || realEmail(order.user?.email);
  if (direct) return direct;
  const id = order.user?._id || order.user;
  if (!id) return null;
  try {
    const User = require('../models/User');
    const u = await User.findById(String(id));
    return realEmail(u?.email);
  } catch (_) {
    return null;
  }
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';

function layout(title, bodyHtml) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:24px 12px;background:#F6ECDA;font-family:Arial,sans-serif;color:#2B1A10">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden">
<div style="background:#3A2214;padding:18px 24px"><img src="${SITE}/images/villagecrunch-logo.png" alt="VillageCrunch" width="110" style="display:block"></div>
<div style="padding:24px;font-size:15px;line-height:1.6">${bodyHtml}</div>
<div style="padding:16px 24px;border-top:1px solid #eadfcf;font-size:13px;color:#6b5646">
<b>Team VillageCrunch</b><br><i style="color:#C2410C">Bihar ka thekua · Ghar jaisa, label jaisa.</i><br>
<a href="${SITE}" style="color:#3A2214">villagecrunch.in</a> · WhatsApp <a href="https://wa.me/916203009518" style="color:#3A2214">${WHATSAPP}</a></div>
</div></body></html>`;
}

function itemsList(order) {
  return (order.items || []).map((i) => `${esc(i.name)} × ${Number(i.quantity) || 1}`).join('<br>');
}

function build(event, order) {
  const name = firstName(order.shippingAddress?.name);
  const hi = name ? `Namaste ${esc(name)} ji 🙏` : 'Namaste 🙏';
  const num = esc(order.orderNumber);
  if (event === 'shipped') {
    const t = require('./whatsapp').trackingFor(order);
    if (!t) return null;
    const isLink = /^https?:\/\//.test(t.link);
    const track = isLink ? `<p style="margin:20px 0"><a href="${esc(t.link)}" style="background:#C2410C;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold">Track your parcel</a></p>` : `<p>Tracking: <b>${esc(t.link)}</b></p>`;
    const html = layout('Your order is on the way', `<p>${hi}</p>
<p>Good news! Your VillageCrunch order <b>#${num}</b> has been dispatched 📦</p>
<p style="background:#FFF8EE;border:1px solid #eadfcf;border-radius:10px;padding:12px 14px">${itemsList(order)}</p>
<p>Courier: <b>${esc(t.courier)}</b><br>It usually reaches you in 3–7 days.</p>${track}
<p>You can also check it anytime at <a href="${SITE}/track" style="color:#3A2214">villagecrunch.in/track</a>. Any question, just reply to this email or WhatsApp us.</p>`);
    const text = `${hi.replace(' 🙏', '')}\n\nYour VillageCrunch order #${order.orderNumber} has been dispatched.\nCourier: ${t.courier}\nTrack: ${t.link}\n\nAny question, reply to this email or WhatsApp ${WHATSAPP}.\n\n- Team VillageCrunch`;
    return { subject: `Your order #${order.orderNumber} is on the way 📦`, html, text };
  }
  if (event === 'delivered') {
    const html = layout('Your order was delivered', `<p>${hi}</p>
<p>Your VillageCrunch order <b>#${num}</b> has been delivered. We hope you enjoy every bite 🧡</p>
<p>How was it? A quick rating helps a small kitchen like ours a lot, and tells us what to make better.</p>
<p style="margin:20px 0"><a href="${SITE}/feedback" style="background:#C2410C;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold">Rate your order</a></p>
<p>Anything not right with the parcel? Reply to this email or WhatsApp us a photo within 7 days and we'll sort it out.</p>`);
    const text = `Your VillageCrunch order #${order.orderNumber} has been delivered. We hope you enjoy it!\n\nRate your order: ${SITE}/feedback\nAnything not right? Reply to this email or WhatsApp ${WHATSAPP} within 7 days.\n\n- Team VillageCrunch`;
    return { subject: `Delivered: your VillageCrunch order #${order.orderNumber}`, html, text };
  }
  return null;
}

const FLAG = { shipped: 'emailShipped', delivered: 'emailDelivered' };

/** Send the email for `event` once. Returns 'sent' | 'skipped:<why>' | 'failed:<msg>'. */
async function notify(order, event) {
  try {
    const flag = FLAG[event];
    if (!flag || !order) return 'skipped:unknown';
    if (order.isTest) return 'skipped:test-order';
    if (order.notified?.[flag]) return 'skipped:already';
    const transport = getTransport();
    if (!transport) return 'skipped:not-set-up';
    const to = await customerEmail(order);
    if (!to) return 'skipped:no-email';
    const msg = build(event, order);
    if (!msg) return 'skipped:no-tracking';
    await transport.sendMail({
      from: { name: 'VillageCrunch', address: process.env.EMAIL_USER || 'hello@villagecrunch.in' },
      replyTo: process.env.EMAIL_USER || 'hello@villagecrunch.in',
      to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    });
    order.notified = { ...(order.notified?.toObject ? order.notified.toObject() : order.notified || {}), [flag]: new Date() };
    await order.save();
    return 'sent';
  } catch (e) {
    console.error(`Order ${event} email failed:`, e.message);
    return `failed:${e.message}`;
  }
}

/* ---------------------------------------------------------------- contact form */

const one = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * Contact form: a short "we got your message" note to the sender, and the full message to
 * hello@ with Reply-To set to the sender, so the team can answer straight from the inbox.
 * The note to the sender never repeats their message text (keeps the form from being used to
 * send arbitrary text to other people). Never throws.
 */
async function contactReceived(contact) {
  const out = { ack: 'skipped', team: 'skipped' };
  try {
    const transport = getTransport();
    if (!transport) return { ack: 'skipped:not-set-up', team: 'skipped:not-set-up' };
    const from = { name: 'VillageCrunch', address: process.env.EMAIL_USER || 'hello@villagecrunch.in' };
    const teamTo = process.env.EMAIL_USER || 'hello@villagecrunch.in';
    const name = one(contact.name, 60);
    const subject = one(contact.subject, 80);
    const to = realEmail(one(contact.email, 120));
    try {
      await transport.sendMail({
        from,
        to: teamTo,
        replyTo: to ? { name, address: to } : undefined,
        subject: `Contact form: ${subject || 'New message'} · ${name}`,
        text: `From: ${name}\nEmail: ${to || one(contact.email, 120)}\nPhone: ${one(contact.phone, 20)}\nSubject: ${subject}\n\n${String(contact.message || '').slice(0, 5000)}\n\nReply to this email to answer them directly.`,
      });
      out.team = 'sent';
    } catch (e) { out.team = `failed:${e.message}`; }
    if (to) {
      try {
        const hi = name ? `Hi ${esc(firstName(name))}` : 'Hi';
        await transport.sendMail({
          from,
          replyTo: from.address,
          to,
          subject: 'We got your message · VillageCrunch',
          html: layout('We got your message', `<p>${hi} 🙏</p>
<p>Thank you for writing to VillageCrunch. We've received your message${subject ? ` about <b>${esc(subject)}</b>` : ''} and will reply to this email within 24 hours, usually much sooner.</p>
<p>If it's about an order that's urgent, you can also WhatsApp us at <a href="https://wa.me/916203009518" style="color:#3A2214">${WHATSAPP}</a>.</p>`),
          text: `${hi.replace(/&[^;]+;/g, '')},\n\nThank you for writing to VillageCrunch. We've received your message and will reply to this email within 24 hours, usually much sooner.\n\nUrgent order question? WhatsApp ${WHATSAPP}.\n\n- Team VillageCrunch`,
        });
        out.ack = 'sent';
      } catch (e) { out.ack = `failed:${e.message}`; }
    } else out.ack = 'skipped:no-email';
  } catch (e) {
    console.error('Contact emails failed:', e.message);
  }
  return out;
}

/* ---------------------------------------------------------------- team updates */

/** Team inboxes from Admin > Settings (alerts.emails); falls back to ADMIN_EMAIL / EMAIL_USER. */
async function teamRecipients({ fallback = true } = {}) {
  let list = [];
  try {
    const Settings = require('../models/Settings');
    const s = await Settings.getSettings();
    const o = s.toObject ? s.toObject() : s;
    list = (o.alerts?.emails || []).filter((e) => realEmail(e));
  } catch (_) { /* settings unavailable */ }
  if (!list.length && fallback) {
    const f = process.env.ADMIN_EMAIL || process.env.EMAIL_USER;
    if (f) list = [f];
  }
  return list;
}

const TEAM_TITLE = {
  shipped: ['📦', 'Picked up by courier'],
  delivered: ['✅', 'Delivered'],
  returned: ['↩️', 'Returning to us (RTO)'],
  cancelled: ['❌', 'Cancelled'],
};

/** Short courier-update email to the team: "Delivered: #ORD... · Rs 449 COD · Thane". Never throws. */
async function teamUpdate(order, status, { note } = {}) {
  try {
    const t = TEAM_TITLE[status];
    if (!t || !order || order.isTest) return 'skipped';
    const transport = getTransport();
    if (!transport) return 'skipped:not-set-up';
    const to = await teamRecipients();
    if (!to.length) return 'skipped:no-recipients';
    const cod = order.paymentInfo?.method === 'cod';
    const amount = `₹${Math.round(Number(order.totalPrice) || 0).toLocaleString('en-IN')}`;
    const pay = cod ? (status === 'delivered' ? 'COD collected' : 'COD') : 'paid online';
    const a = order.shippingAddress || {};
    const where = [firstName(a.name), a.city].filter(Boolean).join(', ');
    const items = (order.items || []).map((i) => `${i.name} × ${Number(i.quantity) || 1}`).join(', ');
    const d = order.delhivery || {};
    const scan = [d.scan, d.location].filter(Boolean).join(' · ');
    const lines = [
      `${t[1]}: order #${order.orderNumber}`,
      `${amount} · ${pay}${where ? ` · ${where}` : ''}`,
      items,
      scan && `Courier: ${scan}`,
      d.awb && `AWB ${d.awb}`,
      note,
      '',
      `${SITE}/admin`,
    ].filter((x) => x !== undefined && x !== null && x !== false);
    await transport.sendMail({
      from: { name: 'VillageCrunch Orders', address: process.env.EMAIL_USER || 'hello@villagecrunch.in' },
      to,
      subject: `${t[0]} ${t[1]}: #${order.orderNumber} · ${amount}${where ? ` · ${where}` : ''}`,
      text: lines.join('\n'),
    });
    return 'sent';
  } catch (e) {
    console.error(`Team ${status} email failed:`, e.message);
    return `failed:${e.message}`;
  }
}

module.exports = { notify, build, customerEmail, contactReceived, teamRecipients, teamUpdate, __setTransport };
