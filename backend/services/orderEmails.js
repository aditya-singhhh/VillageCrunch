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

/* Email-safe layout (tables + inline styles). Art lives at villagecrunch.in/email/*.png:
   the logo header with a thin Mithila-style border, a small lotus divider and a closing strip. */
const ART = `${SITE}/email`;
const LINK = 'color:#B4441C;text-decoration:none';
function layout(title, bodyHtml) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#EFE3CC">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EFE3CC"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:6px;overflow:hidden;color:#2B1A10">
<tr><td><img src="${ART}/email-header.png" width="600" alt="VillageCrunch" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td style="padding:28px 32px 8px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#3A2A1E">${bodyHtml}</td></tr>
<tr><td align="center" style="padding:8px 32px 0"><img src="${ART}/email-divider.png" width="520" alt="" style="display:block;width:100%;max-width:520px;height:auto;border:0"></td></tr>
<tr><td style="padding:14px 32px 22px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#6b5646;text-align:center">
<b style="color:#2B1A10;font-family:Georgia,serif;font-size:15px">Team VillageCrunch</b><br>
<a href="${SITE}" style="${LINK}">villagecrunch.in</a> &nbsp;·&nbsp; WhatsApp <a href="https://wa.me/916203009518" style="${LINK}">${WHATSAPP}</a> &nbsp;·&nbsp; <a href="https://www.instagram.com/village.crunch" style="${LINK}">@village.crunch</a></td></tr>
<tr><td><img src="${ART}/email-footer.png" width="600" alt="" style="display:block;width:100%;height:auto;border:0"></td></tr>
</table></td></tr></table></body></html>`;
}
const H1 = (t) => `<h1 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;color:#2B1A10;font-weight:normal">${t}</h1>`;
const P = (t, small) => `<p style="margin:0 0 12px${small ? ';font-size:14px;color:#6b5646' : ''}">${t}</p>`;
const BOX = (inner) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0"><tr><td style="background:#FBF5EA;border-left:3px solid #C9962E;padding:12px 16px;font-size:14px;color:#2B1A10">${inner}</td></tr></table>`;
const BTN = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td style="background:#B4441C;border-radius:999px"><a href="${esc(href)}" style="display:inline-block;padding:13px 26px;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none">${label}</a></td></tr></table>`;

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
    const track = isLink ? BTN(t.link, 'Track your parcel') : P(`Tracking: <b>${esc(t.link)}</b>`);
    const html = layout('Your order is on the way', H1('Your thekua is on the way 📦') + P(hi)
      + P(`Your order <b>#${num}</b> has left our kitchen in Bihar and is with the courier.`)
      + BOX(`${itemsList(order)}<br><span style="color:#6b5646">Courier: ${esc(t.courier)} · usually 3–7 days</span>`)
      + track
      + P(`You can also check it anytime at <a href="${SITE}/track" style="${LINK}">villagecrunch.in/track</a>. Any question, just reply to this email.`, true));
    const text = `${hi.replace(' 🙏', '')}\n\nYour VillageCrunch order #${order.orderNumber} has been dispatched.\nCourier: ${t.courier}\nTrack: ${t.link}\n\nAny question, reply to this email or WhatsApp ${WHATSAPP}.\n\n- Team VillageCrunch`;
    return { subject: `Your order #${order.orderNumber} is on the way 📦`, html, text };
  }
  if (event === 'delivered') {
    const html = layout('Your order was delivered', H1('Delivered. Enjoy every bite 🧡') + P(hi)
      + P(`Your order <b>#${num}</b> has been delivered. We hope it tastes just like home.`)
      + P('How was it? A quick rating helps a small kitchen like ours, and tells us what to make better.')
      + BTN(`${SITE}/feedback`, 'Rate your order')
      + P("Anything not right with the parcel? Reply to this email or WhatsApp us a photo within 7 days and we'll sort it out.", true));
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
          html: layout('We got your message', H1('We got your message') + P(`${hi} 🙏`)
            + P(`Thank you for writing to VillageCrunch. We've received your message${subject ? ` about <b>${esc(subject)}</b>` : ''} and will reply to this email within 24 hours, usually much sooner.`)
            + P(`If it's about an order and urgent, you can also WhatsApp us at <a href="https://wa.me/916203009518" style="${LINK}">${WHATSAPP}</a>.`, true)),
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
      html: layout(t[1], H1(`${t[0]} ${esc(t[1])}`) + P(`Hi team, an update on order <b>#${esc(order.orderNumber)}</b>.`)
        + BOX([`<b>${esc(amount)}</b> · ${esc(pay)}${where ? ` · ${esc(where)}` : ''}`, esc(items), scan && `<span style="color:#6b5646">Courier: ${esc(scan)}</span>`, d.awb && `<span style="color:#6b5646">AWB ${esc(d.awb)}</span>`, note && esc(note)].filter(Boolean).join('<br>'))
        + BTN(`${SITE}/admin`, 'Open admin')),
    });
    return 'sent';
  } catch (e) {
    console.error(`Team ${status} email failed:`, e.message);
    return `failed:${e.message}`;
  }
}

/** Order confirmation email body (used by config/email.sendOrderConfirmationEmail). */
function confirmationEmail(order) {
  const name = firstName(order.shippingAddress?.name);
  const hi = name ? `Namaste ${esc(name)} ji 🙏` : 'Namaste 🙏';
  const cod = order.paymentInfo?.method === 'cod';
  const total = `₹${Math.round(Number(order.totalPrice) || 0).toLocaleString('en-IN')}`;
  const html = layout('Order received', H1('Thank you, your order is in 🧡') + P(hi)
    + P(`We've received your order <b>#${esc(order.orderNumber)}</b>. It will be made fresh in our kitchen in Bihar and dispatched in 1–2 days.`)
    + BOX(`${itemsList(order)}<br><b>Total: ${total}</b> <span style="color:#6b5646">· ${cod ? 'Cash on Delivery' : 'Paid online'}</span>`)
    + P("We'll email you the tracking link as soon as it ships.")
    + P(`Check your order anytime at <a href="${SITE}/track" style="${LINK}">villagecrunch.in/track</a>. Any question, just reply to this email.`, true));
  const text = `Thank you for your order #${order.orderNumber} (${total}, ${cod ? 'Cash on Delivery' : 'paid online'}). It will be made fresh and dispatched in 1-2 days. We'll email the tracking link when it ships.\n\nTrack: ${SITE}/track\n\n- Team VillageCrunch`;
  return { subject: `Order received: #${order.orderNumber} · VillageCrunch`, html, text };
}

/** New-order email for the team (used by config/email.sendAdminOrderNotification). */
function teamNewOrder(order, user = {}) {
  const a = order.shippingAddress || {};
  const cod = order.paymentInfo?.method === 'cod';
  const total = `₹${Math.round(Number(order.totalPrice) || 0).toLocaleString('en-IN')}`;
  const rows = (order.items || []).map((i) => `${esc(i.name)} × ${Number(i.quantity) || 1} <span style="color:#6b5646">· ₹${Math.round((Number(i.price) || 0) * (Number(i.quantity) || 1))}</span>`).join('<br>');
  const promo = order.promocodeDiscount > 0 ? `<br><span style="color:#6b5646">Promo ${esc(order.promocode?.code || '')}: −₹${Math.round(order.promocodeDiscount)}</span>` : '';
  const addr = [a.street, a.city, a.state, a.pincode].filter(Boolean).map(esc).join(', ');
  const html = layout('New order', H1('🛒 We got a new order!') + P(`Hi team, order <b>#${esc(order.orderNumber)}</b> just came in.`)
    + BOX(`<b>${total}</b> · ${cod ? 'Cash on Delivery' : 'Paid online'}${promo}`)
    + BOX(rows || '-')
    + BOX(`<b>${esc(a.name || user.name || '')}</b><br>📞 ${esc(a.phone || user.phone || '')}<br>📍 ${addr}`)
    + BTN(`${SITE}/admin`, 'Open admin'));
  const text = `We got a new order! #${order.orderNumber}\n${total} · ${cod ? 'COD' : 'Paid online'}\n${(order.items || []).map((i) => `${i.name} x${i.quantity}`).join(', ')}\n${a.name || ''} · ${a.phone || ''}\n${[a.street, a.city, a.state, a.pincode].filter(Boolean).join(', ')}\n\n${SITE}/admin`;
  return { subject: `🛒 New order ${total} · ${cod ? 'COD' : 'Paid'} · ${a.city || ''} · #${order.orderNumber}`, html, text };
}

/** Send a prepared { subject, html, text } to the team list. */
async function sendTeam(msg) {
  try {
    const transport = getTransport();
    if (!transport) return 'skipped:not-set-up';
    const to = await teamRecipients();
    if (!to.length) return 'skipped:no-recipients';
    await transport.sendMail({ from: { name: 'VillageCrunch Orders', address: process.env.EMAIL_USER || 'hello@villagecrunch.in' }, to, ...msg });
    return 'sent';
  } catch (e) {
    console.error('Team email failed:', e.message);
    return `failed:${e.message}`;
  }
}

module.exports = { sendTeam, notify, build, customerEmail, contactReceived, teamRecipients, teamUpdate, confirmationEmail, teamNewOrder, layout, __setTransport };
