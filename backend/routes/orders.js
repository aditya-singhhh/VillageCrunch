const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const Order = require('../models/Order');
const User = require('../models/User');
const Product = require('../models/Product');
const LiveOrder = require('../models/LiveOrder');
const Promocode = require('../models/Promocode');
const { protect, admin } = require('../middleware/auth');
const { sendOrderConfirmationEmail, sendAdminOrderNotification } = require('../config/email');
const { sendAdminOrderSMS, sendCustomerOrderSMS } = require('../config/sms');
const { orderRateLimit, securityMonitor } = require('../middleware/security');
const { priceCart, cartSignature, PricingError, round2 } = require('../services/pricing');

const ORDER_STATUSES = Order.schema.path('status').enumValues;

// Generate unique, hard-to-guess order number
const generateOrderNumber = () => {
  const timestamp = Date.now().toString().slice(-8);
  const random = crypto.randomInt(0, 1000).toString().padStart(3, '0');
  return `ORD${timestamp}${random}`;
};

const cleanString = (v, max = 200) => String(v ?? '').trim().slice(0, max);

// Release stock we reserved for an order that did not complete
const restoreStock = async (lines) => {
  for (const l of lines) {
    await Product.updateOne({ _id: l.product, }, { $inc: { stock: l.quantity } });
  }
};

// @route   POST /api/orders
// @desc    Create an order. Prices, shipping, tax and discounts are computed on the
//          server; online payments must be backed by a verified Razorpay payment.
// @access  Private
router.post('/', protect, orderRateLimit, securityMonitor, async (req, res) => {
  const reserved = [];
  let claimedLiveOrder = null;

  const releaseLiveOrder = async () => {
    if (claimedLiveOrder) {
      await LiveOrder.updateOne({ _id: claimedLiveOrder._id }, { $set: { status: 'paid' } });
    }
  };

  try {
    const { items, shippingAddress, paymentInfo, promocode } = req.body;

    // --- Basic input validation -------------------------------------------------
    const addr = shippingAddress || {};
    const address = {
      name: cleanString(addr.name, 100),
      phone: cleanString(addr.phone, 20),
      street: cleanString(addr.street, 300),
      city: cleanString(addr.city, 100),
      state: cleanString(addr.state, 100),
      pincode: cleanString(addr.pincode, 6),
    };
    if (!address.name || !address.phone) {
      return res.status(400).json({ message: 'Shipping address name and phone are required' });
    }
    if (!address.street || !address.city || !/^[1-9][0-9]{5}$/.test(address.pincode)) {
      return res.status(400).json({ message: 'A complete shipping address with a valid 6-digit PIN code is required' });
    }

    const rawMethod = String(paymentInfo?.method || '').toLowerCase();
    if (rawMethod !== 'cod' && rawMethod !== 'online') {
      return res.status(400).json({ message: 'Payment method is required' });
    }
    const method = rawMethod === 'cod' ? 'cod' : 'Online';

    // --- Authoritative pricing ----------------------------------------------------
    let liveOrder = null;
    let promocodeCode = typeof promocode === 'string' ? promocode : promocode?.code;

    if (method === 'Online') {
      const razorpayOrderId = cleanString(paymentInfo.razorpayOrderId, 100);
      if (!razorpayOrderId) {
        return res.status(400).json({ message: 'Payment details are required for online orders' });
      }
      // Atomically claim the verified payment so it can only ever create ONE order
      liveOrder = await LiveOrder.findOneAndUpdate(
        { razorpayOrderId, user: req.user._id, paymentVerified: true, status: 'paid' },
        { $set: { status: 'converted_to_order' } },
        { new: true }
      );
      if (!liveOrder) {
        // The Razorpay webhook may already have created this order: return it instead of an error
        const done = await LiveOrder.findOne({ razorpayOrderId, user: req.user._id, status: 'converted_to_order' });
        const existing = done?.finalOrderId ? await Order.findById(String(done.finalOrderId)) : null;
        if (existing) return res.status(200).json(existing);
        return res.status(402).json({
          message: 'We could not find a verified payment for this order. If you were charged, please contact support.',
          code: 'PAYMENT_NOT_VERIFIED',
        });
      }
      claimedLiveOrder = liveOrder;
      promocodeCode = liveOrder.notes?.get('promocode') || undefined;
    }

    const pricing = await priceCart({
      items,
      paymentMethod: method === 'cod' ? 'cod' : 'online',
      // For online orders the discount was already priced into the payment; usage is recorded below
      promocodeCode: method === 'cod' ? promocodeCode : undefined,
      userId: req.user._id,
    });

    let amounts = {
      itemsPrice: pricing.subtotal,
      shippingPrice: pricing.shipping,
      taxPrice: pricing.tax,
      totalPrice: pricing.total,
      promocodeDiscount: pricing.discount,
      comboDiscount: pricing.comboDiscount || 0,
      prepaidDiscount: pricing.prepaidDiscount || 0,
    };
    let lines = pricing.lines;

    if (method === 'Online') {
      const liveSig = liveOrder.notes?.get('cart_signature');
      if (!liveSig || liveSig !== cartSignature(pricing.lines)) {
        await releaseLiveOrder();
        claimedLiveOrder = null;
        return res.status(409).json({
          message: 'Your cart changed after payment. Please contact support with your payment ID.',
          code: 'CART_MISMATCH',
        });
      }
      // The customer was charged exactly liveOrder.amount; store what they paid for.
      amounts = {
        itemsPrice: liveOrder.priceBreakdown.itemsPrice,
        shippingPrice: liveOrder.priceBreakdown.shippingPrice,
        taxPrice: liveOrder.priceBreakdown.taxPrice,
        totalPrice: liveOrder.amount,
        promocodeDiscount: liveOrder.priceBreakdown.promocodeDiscount || 0,
        comboDiscount: liveOrder.priceBreakdown.comboDiscount || 0,
      };
      const paidPrice = new Map(liveOrder.cartItems.map((c) => [c.productId.toString(), c.price]));
      lines = pricing.lines.map((l) => ({ ...l, price: paidPrice.get(l.product.toString()) ?? l.price }));
    }

    // --- Reserve stock atomically ---------------------------------------------------
    for (const l of lines) {
      const r = await Product.updateOne(
        { _id: l.product, stock: { $gte: l.quantity } },
        { $inc: { stock: -l.quantity } }
      );
      if (r.modifiedCount !== 1) {
        await restoreStock(reserved);
        await releaseLiveOrder();
        claimedLiveOrder = null;
        return res.status(409).json({
          message: `Sorry, ${l.name} just went out of stock.${method === 'Online' ? ' Please contact support for a refund.' : ''}`,
          code: 'INSUFFICIENT_STOCK',
        });
      }
      reserved.push(l);
    }

    // --- Create the order -------------------------------------------------------------
    const orderData = {
      user: req.user._id,
      orderNumber: generateOrderNumber(),
      trackCode: require('../services/trackcode').generate(),
      items: lines.map((l) => ({
        product: l.product,
        name: l.name,
        quantity: l.quantity,
        price: l.price,
        image: l.image,
        weight: l.weight,
      })),
      shippingAddress: address,
      giftMessage: cleanString(req.body.giftMessage, 300) || undefined,
      itemsPrice: round2(amounts.itemsPrice),
      shippingPrice: round2(amounts.shippingPrice),
      taxPrice: round2(amounts.taxPrice),
      totalPrice: round2(amounts.totalPrice),
      promocode: pricing.promo
        ? { code: pricing.promo.code, discount: amounts.promocodeDiscount, description: pricing.promo.description }
        : undefined,
      promocodeDiscount: round2(amounts.promocodeDiscount),
      comboDiscount: round2(amounts.comboDiscount || 0),
      status: 'confirmed',
      tracking: (() => {
        const t = require('../services/metaCapi').trackingFrom(req);
        const lt = liveOrder?.tracking || {};
        return { fbp: t.fbp || lt.fbp, fbc: t.fbc || lt.fbc, ip: t.ip || lt.ip, ua: t.ua || lt.ua };
      })(),
    };

    if (method === 'cod') {
      orderData.paymentInfo = { method: 'cod' };
      orderData.isPaid = false;
      orderData.codVerified = false;
    } else {
      orderData.paymentInfo = {
        method: 'Online',
        razorpayOrderId: liveOrder.razorpayOrderId,
        razorpayPaymentId: liveOrder.razorpayPaymentId,
        razorpaySignature: liveOrder.razorpaySignature,
      };
      orderData.isPaid = true;
      orderData.paidAt = new Date();
    }

    let order;
    try {
      order = await Order.create(orderData);
      require('./leads').markConverted(order.shippingAddress?.phone || req.user?.phone, order._id);
    } catch (createError) {
      await restoreStock(reserved);
      await releaseLiveOrder();
      claimedLiveOrder = null;
      throw createError;
    }

    if (liveOrder) {
      await LiveOrder.updateOne({ _id: liveOrder._id }, { $set: { finalOrderId: order._id } });
    }
    await User.findByIdAndUpdate(req.user._id, { $push: { orders: order._id } });

    // Record promocode usage (this used to be tracked nowhere)
    // (online orders are priced from the paid LiveOrder, so look the code up here)
    const usedPromo =
      pricing.promo ||
      (promocodeCode && amounts.promocodeDiscount > 0
        ? await Promocode.findOne({ code: String(promocodeCode).toUpperCase() })
        : null);
    if (usedPromo && amounts.promocodeDiscount > 0) {
      try {
        await Promocode.updateOne(
          { _id: usedPromo._id },
          {
            $push: { usedBy: { user: req.user._id, orderValue: amounts.itemsPrice, discountAmount: amounts.promocodeDiscount } },
            $inc: { usageCount: 1 },
          }
        );
      } catch (promoError) {
        console.error('Promocode usage tracking failed:', promoError.message);
      }
    }

    // 🔔 Instant phone alert to the shop owner (independent of email/SMS below)
    require('../services/alerts').newOrderAlert(order).catch(() => {});
    require('../services/whatsapp').notify(order, 'placed').catch(() => {});
    // Tell Meta about the sale from the server (same event id as the browser pixel)
    require('../services/metaCapi').sendPurchase(order, { name: req.user.name, email: req.user.email, phone: req.user.phone }).catch(() => {});

    // 📧📱 Send notifications (don't let notification failures affect order creation)
    try {
      // Send confirmation to customer
      const populatedOrder = await Order.findById(order._id).populate('items.product', 'name image');
      
      // Email to customer
      await sendOrderConfirmationEmail(req.user.email, populatedOrder);
      console.log('✅ Customer confirmation email sent to:', req.user.email);

      // SMS to customer (if they have phone number)
      if (req.user.phone) {
        await sendCustomerOrderSMS(req.user.phone, populatedOrder);
        console.log('✅ Customer confirmation SMS sent to:', req.user.phone);
      }

      // Email notification to admin
      await sendAdminOrderNotification(populatedOrder, {
        name: req.user.name,
        email: req.user.email,
        phone: req.user.phone
      });
      console.log('✅ Admin email notification sent for order:', order.orderNumber);

      // SMS notification to admin
      await sendAdminOrderSMS(populatedOrder, {
        name: req.user.name,
        email: req.user.email,
        phone: req.user.phone
      });
      console.log('✅ Admin SMS notification sent for order:', order.orderNumber);

    } catch (notificationError) {
      console.error('❌ Notification sending failed:', notificationError.message);
      // Continue with order creation even if notifications fail
    }

    res.status(201).json(order);
  } catch (error) {
    if (reserved.length) await restoreStock(reserved).catch(() => {});
    if (claimedLiveOrder) await releaseLiveOrder().catch(() => {});
    if (error instanceof PricingError) {
      return res.status(error.status).json({ message: error.message, code: error.code });
    }
    console.error('Order creation error:', error.message);
    res.status(500).json({ message: 'Could not create order. Please try again.' });
  }
});

// Courier block for the public tracking pages: Delhivery (live scans) or an India Post
// Speed Post number entered by hand (e.g. EY123456789IN).
const INDIA_POST_NO = /^[A-Z]{2}\d{9}IN$/i;
function courierView(o) {
  if (o.delhivery?.awb) {
    return {
      name: 'Delhivery',
      state: o.delhivery.state || null,
      location: o.delhivery.location ? String(o.delhivery.location).replace(/_/g, ' ') : null,
      updatedAt: o.delhivery.scanAt || o.delhivery.syncedAt || null,
      trackingUrl: `https://www.delhivery.com/track/package/${encodeURIComponent(o.delhivery.awb)}`,
    };
  }
  const n = String(o.trackingNumber || '').trim().toUpperCase();
  if (INDIA_POST_NO.test(n)) {
    return {
      name: 'India Post Speed Post',
      state: o.status === 'delivered' ? 'Delivered' : 'Booked',
      location: null,
      updatedAt: null,
      trackingNumber: n,
      trackingUrl: 'https://www.indiapost.gov.in',
    };
  }
  return null;
}

// What a customer may see about an order on the public tracking pages: status, items
// and courier progress only - never name, address or phone.
function publicView(o) {
  return ({
    orderNumber: o.orderNumber,
    placedAt: o.createdAt,
    status: o.status,
    total: o.totalPrice,
    payment: o.paymentInfo?.method === 'cod' ? 'cod' : 'online',
    isPaid: !!o.isPaid,
    items: (o.items || []).map((i) => ({ name: i.name, quantity: i.quantity })),
    courier: courierView(o),
    deliveredAt: o.deliveredAt || null,
  });
}

async function freshen(orders) {
  const svc = require('../services/delhivery');
  await Promise.race([
    Promise.all(orders.map((o) => {
      const d = o.delhivery;
      if (!d?.awb || ['delivered', 'returned', 'cancelled'].includes(o.status)) return null;
      if (d.syncedAt && Date.now() - new Date(d.syncedAt).getTime() < 30 * 60 * 1000) return null;
      return svc.syncOrder(o).catch(() => null);
    })),
    new Promise((r) => setTimeout(r, 3000)),
  ]);
}

// @route   POST /api/orders/track  { phone, ref }
// @desc    Public order tracking. Needs the delivery mobile number AND either the order
//          number (or its last 5+ digits) or the delivery PIN code, so a phone number
//          alone never reveals anyone's orders. Returns no name, address or phone.
// @access  Public (rate limited)
const trackLimit = require('express-rate-limit')({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
  message: { message: 'Too many tries. Please wait a few minutes and try again.' } });
router.post('/track', trackLimit, async (req, res) => {
  try {
    const phone = String(req.body?.phone || '').replace(/\D/g, '').slice(-10);
    const ref = String(req.body?.ref || '').trim().toUpperCase().replace(/^#/, '');
    if (phone.length !== 10) return res.status(400).json({ message: 'Enter the 10-digit mobile number used for the order.' });
    const refDigits = ref.replace(/\D/g, '');
    const isPin = /^\d{6}$/.test(ref);
    if (!isPin && refDigits.length < 5) return res.status(400).json({ message: 'Enter your order number (at least the last 5 digits) or the delivery PIN code.' });

    const all = await Order.find({ 'shippingAddress.phone': phone });
    const withPlus = phone.length === 10 ? await Order.find({ 'shippingAddress.phone': `+91${phone}` }) : [];
    const mine = [...all, ...withPlus].filter((o) => !o.isTest).filter((o) => {
      const num = String(o.orderNumber || '').toUpperCase();
      if (isPin && String(o.shippingAddress?.pincode || '') === ref) return true;
      return refDigits.length >= 5 && num.replace(/\D/g, '').endsWith(refDigits);
    }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
    if (!mine.length) return res.status(404).json({ message: 'We could not find an order with these details. Check the number, or message us and we will help.' });

    await freshen(mine);

    res.json({ orders: mine.map(publicView) });
  } catch (error) {
    console.error('Track order error:', error.message);
    res.status(500).json({ message: 'Could not look up the order right now. Please try again.' });
  }
});

// @route   GET /api/orders/t/:code
// @desc    Personal tracking link (villagecrunch.in/t/<code>). The random code is the
//          key, so no phone or order number is asked. Orders packed in the same parcel
//          are shown together. Same public view as /track: no personal details.
// @access  Public (rate limited)
router.get('/t/:code', trackLimit, async (req, res) => {
  try {
    const tc = require('../services/trackcode');
    const code = String(req.params.code || '').toLowerCase();
    if (!tc.isCode(code)) return res.status(404).json({ message: 'This tracking link is not valid. Message us and we will help.' });
    const [order] = (await Order.find({ trackCode: code })).filter((o) => !o.isTest);
    if (!order) return res.status(404).json({ message: 'This tracking link is not valid. Message us and we will help.' });
    const together = order.delhivery?.together?.length
      ? (await Promise.all(order.delhivery.together.map((n) => Order.findOne({ orderNumber: n })))).filter(Boolean)
      : [];
    const all = [order, ...together];
    await freshen([order]);
    res.json({ orders: all.map(publicView) });
  } catch (error) {
    console.error('Track link error:', error.message);
    res.status(500).json({ message: 'Could not look up the order right now. Please try again.' });
  }
});

// @route   POST /api/orders/:id/trackcode  (admin) - get (or create) the order's personal tracking link
router.post('/:id/trackcode', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const tc = require('../services/trackcode');
    const code = await tc.ensure(order);
    res.json({ code, url: tc.url(code) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   GET /api/orders/myorders
// @desc    Get logged in user's orders
// @access  Private
router.get('/myorders', protect, async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .populate('items.product', 'name image')
      .sort({ createdAt: -1 });
    res.json(orders.filter((o) => !o.isTest));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   GET /api/orders/:id
// @desc    Get order by ID
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('user', 'name email phone')
      .populate('items.product', 'name image price');

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // Check if user is admin or order owner
    const isAdmin = req.user.role === 'admin';
    const isOrderOwner = order.user._id.toString() === req.user._id.toString();
    
    if (!isAdmin && !isOrderOwner) {
      return res.status(403).json({ message: 'Not authorized to view this order' });
    }

    // Courier tracking older than 30 min: refresh it (never waits more than 3 s)
    const d = order.delhivery;
    if (d?.awb && !['delivered', 'returned', 'cancelled'].includes(order.status)
      && (!d.syncedAt || Date.now() - new Date(d.syncedAt).getTime() > 30 * 60 * 1000)) {
      await Promise.race([
        require('../services/delhivery').syncOrder(order).catch((e) => console.warn('Tracking sync:', e.message)),
        new Promise((r) => setTimeout(r, 3000)),
      ]);
    }

    res.json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


// @route   PUT /api/orders/:id/pay
// @desc    Mark a Cash-on-Delivery order as paid (Admin). Online orders are only
//          ever marked paid by the verified-payment flow in POST /api/orders.
// @access  Private/Admin
router.put('/:id/pay', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.paymentInfo?.method !== 'cod') {
      return res.status(400).json({ message: 'Only Cash on Delivery orders can be marked paid manually' });
    }
    order.isPaid = true;
    order.paidAt = Date.now();
    res.json(await order.save());
  } catch (error) {
    console.error('Mark paid error:', error.message);
    res.status(500).json({ message: 'Could not update order' });
  }
});

// @route   GET /api/orders
// @desc    Get all orders (Admin)
// @access  Private/Admin
router.get('/', protect, admin, async (req, res) => {
  try {
    // Pull fresh courier tracking first (at most every 10 min; never waits more than 4 s)
    await Promise.race([
      require('../services/delhivery').syncTracking().catch((e) => console.warn('Tracking sync:', e.message)),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
    const orders = await Order.find({})
      .populate('user', 'name email phone')
      .populate('items.product', 'name image price')
      .sort({ createdAt: -1 });
    res.json(req.query.includeTest === '1' ? orders : orders.filter((o) => !o.isTest));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   PUT /api/orders/:id/test
// @desc    Mark / unmark an order as a test order (hidden everywhere, not deleted) (Admin)
// @access  Private/Admin
router.put('/:id/test', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const isTest = req.body?.isTest !== false;
    // Hiding an order that still holds stock gives the stock back (once)
    if (isTest && !order.isTest && order.status !== 'cancelled' && !order.isDelivered) {
      await restoreStock(order.items.map((i) => ({ product: i.product, quantity: i.quantity })));
    }
    order.isTest = isTest;
    await order.save();
    res.json({ _id: order._id, isTest: order.isTest });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   PUT /api/orders/:id/status
// @desc    Update order status (Admin)
// @access  Private/Admin
router.put('/:id/status', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);

    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (!ORDER_STATUSES.includes(req.body.status)) {
      return res.status(400).json({ message: `Status must be one of: ${ORDER_STATUSES.join(', ')}` });
    }

    // Return stock when an order is cancelled for the first time
    if (req.body.status === 'cancelled' && order.status !== 'cancelled') {
      await restoreStock(order.items.map((i) => ({ product: i.product, quantity: i.quantity })));
    }

    order.status = req.body.status;

    if (req.body.status === 'delivered') {
      order.isDelivered = true;
      order.deliveredAt = Date.now();
    }

    if (req.body.trackingNumber) {
      order.trackingNumber = req.body.trackingNumber;
    }

    const updatedOrder = await order.save();
    const waEvent = require('../services/whatsapp').eventForStatus(updatedOrder.status);
    if (waEvent) require('../services/whatsapp').notify(updatedOrder, waEvent).catch(() => {});
    res.json(updatedOrder);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

/* ---------- Shiprocket courier booking (admin) ---------- */
const shiprocket = require('../services/shiprocket');
const srFail = (res, e) => res.status(e instanceof shiprocket.ShiprocketError ? e.status : 500).json({ message: e.message });
const numOr = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : undefined);
const parcelFrom = (b = {}) => Object.fromEntries(
  ['weight', 'length', 'breadth', 'height'].map((k) => [k, numOr(b[k])]).filter(([, v]) => v !== undefined),
);

// @route GET /api/orders/shiprocket/rates?from=560078&to=811212&weight=1&cod=0  (admin)
// Couriers and prices between any two pincodes, no order needed.
router.get('/shiprocket/rates', protect, admin, async (req, res) => {
  try {
    const { from, to, weight, cod, value, length, breadth, height } = req.query;
    res.json(await shiprocket.ratesBetween({ from, to, weight, cod: cod === '1' || cod === 'true', declaredValue: value, length, breadth, height }));
  } catch (e) { srFail(res, e); }
});

// @route GET /api/orders/:id/shiprocket/couriers  (admin) - couriers and prices for this order
router.get('/:id/shiprocket/couriers', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json(await shiprocket.couriersFor(order, parcelFrom(req.query)));
  } catch (e) { srFail(res, e); }
});

// @route POST /api/orders/:id/shiprocket/book  (admin) - book the courier, mark shipped
router.post('/:id/shiprocket/book', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const user = await User.findById(order.user).catch(() => null);
    const courierId = numOr(req.body?.courierId);
    const booked = await shiprocket.book(order, { courierId, parcel: parcelFrom(req.body?.parcel) }, user || {});
    if (booked.status === 'shipped') require('../services/whatsapp').notify(booked, 'shipped').catch(() => {});
    res.json({ _id: booked._id, status: booked.status, trackingNumber: booked.trackingNumber, shiprocket: booked.shiprocket, trackingUrl: shiprocket.trackingUrl(booked.shiprocket?.awb) });
  } catch (e) { srFail(res, e); }
});

// @route POST /api/orders/:id/shiprocket/cancel  (admin) - cancel booking before pickup, to re-book
router.post('/:id/shiprocket/cancel', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const o = await shiprocket.cancel(order);
    res.json({ _id: o._id, status: o.status, trackingNumber: o.trackingNumber || '', shiprocket: o.shiprocket });
  } catch (e) { srFail(res, e); }
});

// @route GET /api/orders/:id/shiprocket/label  (admin) - shipping label PDF link
router.get('/:id/shiprocket/label', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json({ labelUrl: await shiprocket.label(order) });
  } catch (e) { srFail(res, e); }
});

/* ---------- Delhivery One courier booking (admin) ---------- */
const delhivery = require('../services/delhivery');
const dlFail = (res, e) => res.status(e instanceof delhivery.DelhiveryError ? e.status : 500).json({ message: e.message });
const dlOut = (o) => ({ _id: o._id, status: o.status, trackingNumber: o.trackingNumber || '', delhivery: o.delhivery, trackingUrl: delhivery.trackingUrl(o.delhivery?.awb) });

// @route GET /api/orders/:id/delhivery/quote  (admin) - can Delhivery deliver, and at what price
router.get('/:id/delhivery/quote', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json(await delhivery.quote(order, parcelFrom(req.query), { location: req.query.pickupLocation, pincode: req.query.pickupPincode }));
  } catch (e) { dlFail(res, e); }
});

// @route POST /api/orders/delhivery/sync  (admin) - refresh tracking of every open Delhivery shipment now
router.post('/delhivery/sync', protect, admin, async (req, res) => {
  try { res.json(await delhivery.syncTracking({ force: true })); } catch (e) { dlFail(res, e); }
});

// @route POST /api/orders/delhivery/sync-tick  (public) - scheduled wake-up; runs at most every 10 min, says nothing back
router.post('/delhivery/sync-tick', async (req, res) => {
  // Waits for the run (Cloud Run pauses work done after the reply), but never longer than 25 s
  await Promise.race([
    delhivery.syncTracking().catch((e) => console.warn('Tracking sync:', e.message)),
    new Promise((r) => setTimeout(r, 25000)),
  ]);
  res.json({ ok: true });
});

// @route POST /api/orders/:id/delhivery/track  (admin) - refresh this order's tracking now
router.post('/:id/delhivery/track', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    await delhivery.syncOrder(order);
    res.json({ ...dlOut(order), isPaid: order.isPaid, isDelivered: order.isDelivered });
  } catch (e) { dlFail(res, e); }
});

// @route POST /api/orders/:id/delhivery/book  (admin) - create shipment, request pickup (shipped once picked up)
router.post('/:id/delhivery/book', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const user = await User.findById(order.user).catch(() => null);
    // Optional: other orders from the same customer packed into this one parcel
    const ids = Array.isArray(req.body?.together) ? req.body.together.slice(0, 5).map(String).filter((i) => i !== String(order._id)) : [];
    const together = [];
    for (const id of ids) {
      const o = await Order.findById(id).catch(() => null);
      if (!o) return res.status(404).json({ message: 'One of the orders to pack together was not found' });
      together.push(o);
    }
    const booked = await delhivery.book(order, { parcel: parcelFrom(req.body?.parcel), mode: req.body?.mode === 'Express' ? 'Express' : 'Surface', pickup: req.body?.pickup || {}, together }, user || {});
    // Older orders get their personal tracking link when they ship
    await require('../services/trackcode').ensure(order).catch(() => null);
    res.json(dlOut(booked));
  } catch (e) { dlFail(res, e); }
});

// @route POST /api/orders/:id/delhivery/cancel  (admin) - cancel before pickup, to re-book
router.post('/:id/delhivery/cancel', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json(dlOut(await delhivery.cancel(order)));
  } catch (e) { dlFail(res, e); }
});

// @route GET /api/orders/:id/delhivery/label  (admin) - shipping label PDF link
router.get('/:id/delhivery/label', protect, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json({ labelUrl: await delhivery.label(order) });
  } catch (e) { dlFail(res, e); }
});

module.exports = router;
