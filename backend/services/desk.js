/**
 * WhatsApp Desk: works out who the team should message today, and with what.
 *
 * Messages go out from the business WhatsApp number by hand (one tap opens WhatsApp with the
 * text ready); every send is logged in WaMessage so nobody is messaged twice and the team can see
 * what was sent to whom. Nothing here sends anything by itself and nothing runs on a schedule:
 * the queue is computed only when an admin opens the Desk (no extra cost).
 */
const SITE = process.env.SITE_URL || 'https://villagecrunch.in';
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

/** Template keys, in the order the Desk shows them. Text is editable in Admin. */
const DEFAULT_TEMPLATES = {
  order_delayed_cod:
    "Namaste {name} 🙏\nThank you for your patience with your order {order}. It took us a little longer than usual, and we're sorry about that. Your order is being prepared fresh in our kitchen in Bihar and will ship {shipBy}.\nPlease reply YES to confirm you'd still like it, and we'll send the tracking link as soon as it's on its way.\n\n– Team VillageCrunch",
  order_delayed:
    "Namaste {name} 🙏\nThank you for your patience with your order {order}. It took us a little longer than usual, and we're sorry about that. Your order is being prepared fresh in our kitchen in Bihar and will ship {shipBy}. We'll send you the tracking link as soon as it's on its way.\n\n– Team VillageCrunch",
  order_confirm_cod:
    'Namaste {name} 🙏\nThank you for your order {order} ({total}, cash on delivery)! Please reply YES to confirm, and our kitchen in Bihar will start preparing it.\n\n– Team VillageCrunch',
  order_confirmed:
    "Namaste {name} 🙏\nThank you for your order {order}! It's confirmed with us and our kitchen in Bihar is now preparing your {item}.\nWe'll send you the tracking link as soon as it ships.\n\n– Team VillageCrunch",
  order_shipped:
    'Namaste {name} 🙏\nYour order {order} is on its way! You can track it here:\n{tracking}\n\n– Team VillageCrunch',
  order_review:
    "Namaste {name} 🙏\nYour order was delivered. How did you like it? Did it reach you fresh and in good shape?\n\nWe'd love to hear your honest feedback. You can also leave a quick review here:\n{review}\n(Log in with the same phone number you ordered with.)\n\n– Team VillageCrunch",
  order_reorder:
    "Namaste {name} 🙏\nHope you enjoyed your {item}! Whenever you'd like more, you can order here:\n{shop}\n\n– Team VillageCrunch",
  lead_1:
    "Namaste {name} 🙏\nYou left {item} in your cart on villagecrunch.in. Any question about delivery or payment? Just reply here and we'll help.\n{link}\n\n– Team VillageCrunch",
  lead_2:
    "Namaste {name} 🙏\nStill thinking about it? A few things our customers like to know:\n• Made fresh in our kitchen in Bihar\n• Delivered across India, with tracking\n• Cash on delivery available\n\nOrder here: {link}\n\n– Team VillageCrunch",
  lead_3:
    "Namaste {name} 🙏\nA last reminder from us: your {item} is still waiting. Use code {code} for ₹100 off on orders of ₹449 and above.\n{link}\n\nIf you're not interested, just reply STOP and we won't message again.\n\n– Team VillageCrunch",
};

const TEMPLATE_LABELS = {
  order_delayed_cod: 'Delayed COD order: sorry + confirm',
  order_delayed: 'Delayed order: sorry + ship date',
  order_confirm_cod: 'COD order: ask to confirm',
  order_confirmed: 'Prepaid order: confirmed, in the kitchen',
  order_shipped: 'Shipped: tracking link',
  order_review: 'Delivered: how was it + review',
  order_reorder: 'Reorder nudge (about 3 weeks later)',
  lead_1: 'Abandoned checkout: same day',
  lead_2: 'Abandoned checkout: day 3',
  lead_3: 'Abandoned checkout: day 7 (last, with code)',
};

const DEFAULT_CODES = { leadCode: 'CART100', shipBy: 'in the next 2 days' };
const DELAY_AFTER = 3 * DAY; // unshipped this long = say sorry

// Statuses after which we stop the automatic follow-up for that person/order.
const CLOSED = new Set(['replied', 'opted_out', 'wrong_number']);

const ten = (p) => String(p || '').replace(/\D/g, '').slice(-10);
const firstName = (n) => {
  const f = String(n || '').trim().split(/\s+/)[0] || '';
  if (!/^[a-zÀ-ɏ.'-]{2,}$/i.test(f)) return '';
  return f.charAt(0).toUpperCase() + f.slice(1).toLowerCase().replace(/\.+$/, '');
};
const inr = (n) => (Number(n) ? `₹${Math.round(Number(n)).toLocaleString('en-IN')}` : '');
/** "Thekua · Jaggery & Desi Ghee (400 g)" -> "Thekua (Jaggery & Desi Ghee, 400 g)" reads better in a sentence. */
const itemName = (name) => {
  const s = String(name || '').trim();
  if (!s) return 'thekua';
  const m = s.match(/^(.*?)\s*(?:\(([^)]*)\))?$/);
  const parts = m[1].split('·').map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return s;
  return `${parts[0]} (${parts.slice(1).join(', ')}${m[2] ? `, ${m[2].trim()}` : ''})`;
};
const firstItem = (items) => (Array.isArray(items) && items[0] ? items[0] : null);
const productLink = (item) => {
  const id = item && (item.productId || (item.product && (item.product._id || item.product)));
  return id ? `${SITE}/product/${id}` : `${SITE}/products`;
};

function trackingLink(order) {
  if (order?.trackCode) return require('./trackcode').url(order.trackCode);
  try { return require('./whatsapp').trackingFor(order)?.link || ''; } catch (_) { return ''; }
}

/** Fill {name}, {item} … ; an empty {name} leaves a clean "Namaste 🙏". */
function render(text, vars) {
  return String(text || '')
    .replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k])))
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,!?.])/g, '$1')
    .replace(/\( *\)/g, '')
    .trim();
}

function orderVars(order, codes) {
  const a = order.shippingAddress || {};
  const item = firstItem(order.items);
  return {
    name: firstName(a.name || a.fullName),
    order: order.orderNumber ? `#${order.orderNumber}` : '',
    total: inr(order.totalPrice),
    item: itemName(item && item.name),
    tracking: trackingLink(order),
    review: `${SITE}/feedback`,
    shop: item ? productLink(item) : `${SITE}/products`,
    code: codes.leadCode,
    shipBy: codes.shipBy,
  };
}

function leadVars(lead, codes) {
  const item = firstItem(lead.items);
  return {
    name: firstName(lead.name),
    item: itemName(item && item.name),
    total: inr(lead.total),
    link: item ? productLink(item) : `${SITE}/products`,
    code: codes.leadCode,
  };
}

const at = (d) => (d ? new Date(d).getTime() : 0);

/**
 * Build the to-do queue.
 * @param {{orders:Array, leads:Array, messages:Array, templates:Object, codes:Object, now?:number}} data
 * @returns {Array<{key, kind, refId, phone, name, step, label, reason, priority, dueAt, text}>}
 */
function computeQueue({ orders = [], leads = [], messages = [], templates = {}, codes = {}, now = Date.now() }) {
  const tpl = { ...DEFAULT_TEMPLATES, ...templates };
  const cfg = { ...DEFAULT_CODES, ...codes };
  const queue = [];

  const sentFor = new Map(); // `${kind}:${refId}` -> messages
  const byPhone = new Map(); // phone -> messages
  for (const m of messages) {
    const k = `${m.kind}:${m.refId}`;
    if (!sentFor.has(k)) sentFor.set(k, []);
    sentFor.get(k).push(m);
    const p = ten(m.phone);
    if (!byPhone.has(p)) byPhone.set(p, []);
    byPhone.get(p).push(m);
  }
  const hasStep = (kind, refId, step) => (sentFor.get(`${kind}:${refId}`) || []).some((m) => m.step === step || (Array.isArray(step) && step.includes(m.step)));
  const optedOut = (phone) => (byPhone.get(phone) || []).some((m) => m.status === 'opted_out' || m.status === 'wrong_number');

  const push = (o) => {
    queue.push({ ...o, text: render(tpl[o.step], o.vars), label: TEMPLATE_LABELS[o.step] || o.step });
  };

  /* ---------- orders ---------- */
  const customerPhones = new Set();
  const lastOrderAt = new Map();
  for (const o of orders) {
    const p = ten(o.shippingAddress && o.shippingAddress.phone);
    if (!p) continue;
    if (['confirmed', 'processing', 'shipped', 'delivered'].includes(o.status)) customerPhones.add(p);
    lastOrderAt.set(p, Math.max(lastOrderAt.get(p) || 0, at(o.createdAt)));
  }

  for (const o of orders) {
    const phone = ten(o.shippingAddress && o.shippingAddress.phone);
    if (!phone || optedOut(phone)) continue;
    const id = String(o._id);
    const vars = orderVars(o, cfg);
    const base = { kind: 'order', refId: id, phone, name: (o.shippingAddress && o.shippingAddress.name) || '', vars, orderNumber: o.orderNumber, status: o.status };
    const cod = o.paymentInfo && o.paymentInfo.method === 'cod';
    const placed = at(o.createdAt);

    // 1) Unshipped for 3+ days: say sorry with a ship date (replaces the plain confirmation)
    const unshipped = ['confirmed', 'processing'].includes(o.status) && !(o.delhivery && o.delhivery.pickedUpAt);
    if (unshipped && now - placed >= DELAY_AFTER) {
      if (!hasStep('order', id, ['order_delayed', 'order_delayed_cod'])) {
        const step = cod && !o.codVerified ? 'order_delayed_cod' : 'order_delayed';
        push({ ...base, step, priority: 1, dueAt: placed + DELAY_AFTER, reason: `Not shipped for ${Math.floor((now - placed) / DAY)} days` });
      }
    } else if (unshipped && !hasStep('order', id, ['order_confirm_cod', 'order_confirmed', 'order_delayed', 'order_delayed_cod'])) {
      // Just placed: personal confirmation (COD asks to confirm; prepaid says "in the kitchen")
      const step = cod && !o.codVerified ? 'order_confirm_cod' : 'order_confirmed';
      push({ ...base, step, priority: step === 'order_confirm_cod' ? 1 : 2, dueAt: placed, reason: cod ? 'New COD order' : 'New prepaid order' });
    }

    // 2) On its way: tracking link (once there's a tracking link and it's moving)
    const moving = o.status === 'shipped' || (o.delhivery && o.delhivery.pickedUpAt);
    if (moving && vars.tracking && o.status !== 'delivered' && !hasStep('order', id, 'order_shipped')) {
      push({ ...base, step: 'order_shipped', priority: 2, dueAt: at(o.delhivery && o.delhivery.pickedUpAt) || placed, reason: 'Shipped' });
    }

    // 3) Delivered 1–14 days ago: how was it + review
    const delivered = o.status === 'delivered' ? at(o.deliveredAt) || at(o.updatedAt) : 0;
    if (delivered && now - delivered >= 20 * HOUR && now - delivered <= 14 * DAY && !hasStep('order', id, 'order_review')) {
      push({ ...base, step: 'order_review', priority: 3, dueAt: delivered + 20 * HOUR, reason: 'Delivered' });
    }

    // 4) Delivered 21–60 days ago and no newer order: reorder nudge
    if (delivered && now - delivered >= 21 * DAY && now - delivered <= 60 * DAY
      && (lastOrderAt.get(phone) || 0) <= placed && !hasStep('order', id, 'order_reorder')) {
      push({ ...base, step: 'order_reorder', priority: 5, dueAt: delivered + 21 * DAY, reason: 'Delivered 3+ weeks ago' });
    }
  }

  /* ---------- abandoned checkouts ---------- */
  const TEST = new Set(['9000000000', '6203009518', '7204999567']);
  for (const l of leads) {
    const phone = ten(l.phone);
    if (!phone || TEST.has(phone) || l.converted || l.status === 'converted' || l.status === 'opted_out') continue;
    if (customerPhones.has(phone) || optedOut(phone)) continue;
    const seen = at(l.lastSeenAt) || at(l.createdAt);
    if (now - seen > 30 * DAY) continue; // gone cold
    const id = String(l._id);
    const sent = sentFor.get(`lead:${id}`) || []; // a skipped step still counts as that touch
    if (sent.some((m) => CLOSED.has(m.status))) continue; // replied / said no: the team takes it from the chat
    // Leads marked "contacted" by hand before the Desk existed count as touch 1.
    let touches = sent.filter((m) => /^lead_/.test(m.step)).length;
    let lastTouch = Math.max(0, ...sent.map((m) => at(m.sentAt) || at(m.createdAt)));
    if (!touches && l.status === 'contacted') { touches = 1; lastTouch = at(l.updatedAt) || seen; }
    if (touches >= 3) continue;
    const step = `lead_${touches + 1}`;
    const waitFromSeen = [HOUR, 3 * DAY, 7 * DAY][touches];
    const due = Math.max(seen + waitFromSeen, lastTouch ? lastTouch + 2 * DAY : 0);
    if (now < due) continue;
    push({
      kind: 'lead', refId: id, phone, name: l.name || '', step, vars: leadVars(l, cfg),
      priority: touches === 0 ? 3 : 4, dueAt: due, reason: `Left checkout${l.total ? ` (${inr(l.total)})` : ''}`, touch: touches + 1,
    });
  }

  queue.sort((a, b) => a.priority - b.priority || a.dueAt - b.dueAt);
  return queue.map(({ vars, ...q }) => ({ ...q, key: `${q.kind}:${q.refId}:${q.step}` }));
}

/** Per-phone customer summary for the Customers tab. */
function summarizeCustomers(orders, messages) {
  const map = new Map();
  for (const o of orders) {
    const p = ten(o.shippingAddress && o.shippingAddress.phone);
    if (!p) continue;
    const c = map.get(p) || { phone: p, name: '', orders: 0, spent: 0, lastOrderAt: null, lastStatus: '', messages: 0, lastMessageAt: null };
    c.name = c.name || (o.shippingAddress && o.shippingAddress.name) || '';
    if (!['cancelled', 'pending'].includes(o.status)) { c.orders += 1; c.spent += Number(o.totalPrice) || 0; }
    if (!c.lastOrderAt || at(o.createdAt) > at(c.lastOrderAt)) { c.lastOrderAt = o.createdAt; c.lastStatus = o.status; c.lastOrderId = String(o._id); c.lastOrderNumber = o.orderNumber; }
    map.set(p, c);
  }
  for (const m of messages) {
    const c = map.get(ten(m.phone));
    if (!c || m.status === 'skipped') continue;
    c.messages += 1;
    if (!c.lastMessageAt || at(m.sentAt) > at(c.lastMessageAt)) c.lastMessageAt = m.sentAt;
  }
  return [...map.values()].sort((a, b) => at(b.lastOrderAt) - at(a.lastOrderAt));
}

/** All templates filled in for one order or lead, for the "Message" composer. */
function composeFor({ order, lead, templates = {}, codes = {}, custom = [] }) {
  const tpl = { ...DEFAULT_TEMPLATES, ...templates };
  const cfg = { ...DEFAULT_CODES, ...codes };
  const vars = order ? orderVars(order, cfg) : leadVars(lead, cfg);
  if (order && !vars.link) vars.link = vars.shop;
  const keys = Object.keys(DEFAULT_TEMPLATES).filter((k) => (order ? k.startsWith('order_') : k.startsWith('lead_')));
  const mine = custom
    .filter((c) => c && c.text && (c.for === 'any' || c.for === (order ? 'order' : 'lead')))
    .map((c) => ({ key: `custom_${c.id}`, label: `★ ${c.name}`, text: render(c.text, vars), custom: true }));
  return [...mine, ...keys.map((key) => ({ key, label: TEMPLATE_LABELS[key], text: render(tpl[key], vars) }))];
}

module.exports = { composeFor, DEFAULT_TEMPLATES, TEMPLATE_LABELS, DEFAULT_CODES, computeQueue, summarizeCustomers, render, firstName, itemName, ten };
