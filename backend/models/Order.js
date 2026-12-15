const mongoose = require('mongoose');
const { defineModel } = require('../db');

const orderSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  trackCode: { type: String, index: true }, // personal tracking link /t/<code>
  orderNumber: {
    type: String,
    unique: true,
    required: true,
  },
  items: [
    {
      product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true,
      },
      name: String,
      image: String,
      quantity: { type: Number, required: true, min: 1 },
      price: { type: Number, required: true },
      weight: String,
    },
  ],
  // Test orders are hidden from admin lists, totals and the customer's account (kept, not deleted)
  isTest: { type: Boolean, default: false },
  // Ad attribution (Meta browser ids at checkout) and whether Meta was told about the sale
  tracking: {
    fbp: String,
    fbc: String,
    ip: String,
    ua: String,
    metaSentAt: Date,
  },
  // Optional message printed on the gift card in the box
  giftMessage: { type: String, trim: true, maxlength: 300 },
  shippingAddress: {
    name: String,
    phone: String,
    street: String,
    city: String,
    state: String,
    pincode: String,
  },
  paymentInfo: {
    razorpayOrderId: String,
    razorpayPaymentId: String,
    razorpaySignature: String,
    method: {
      type: String,
      enum: ['Online', 'cod'],
      required: true,
    },
  },
  itemsPrice: { type: Number, required: true },
  shippingPrice: { type: Number, required: true, default: 0 },
  taxPrice: { type: Number, required: true, default: 0 },
  totalPrice: { type: Number, required: true },
  promocode: {
    code: String,
    discount: { type: Number, default: 0 },
    description: String,
  },
  promocodeDiscount: { type: Number, default: 0 },
  // Saving from thekua + nimki (+ sattu) combos, applied before any promo code
  comboDiscount: { type: Number, default: 0 },
  prepaidDiscount: { type: Number, default: 0 }, // pay-online saving
  status: {
    type: String,
    enum: [
      'pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'returned', // came back to us (RTO): set by Delhivery tracking sync
      'cancelled',
    ],
    default: 'pending',
  },
  codVerified: { type: Boolean, default: false },
  isPaid: { type: Boolean, default: false },
  paidAt: Date,
  isDelivered: { type: Boolean, default: false },
  deliveredAt: Date,
  trackingNumber: String,
  // When each automatic WhatsApp update / email was sent (each goes at most once)
  notified: {
    placed: Date,
    shipped: Date,
    delivered: Date,
    emailShipped: Date,
    emailDelivered: Date,
  },
  // Courier booking made through Shiprocket from the admin page
  shiprocket: {
    orderId: String,
    shipmentId: String,
    awb: String,
    courier: String,
    courierId: Number,
    rate: Number,
    labelUrl: String,
    pickupRequested: Boolean,
    bookedAt: Date,
    attempts: Number, // how many Shiprocket orders were created (a cancelled one needs a new id)
  },
  // Courier booking made directly with Delhivery One from the admin page
  delhivery: {
    awb: String,
    labelUrl: String,
    pickupRequested: Boolean,
    weight: Number,
    mode: String, // Surface or Express
    pickupLocation: String,
    bookedAt: Date,
    attempts: Number, // cancelled bookings so far (a re-booking needs a new order id)
    together: [String], // other order numbers packed in the same parcel (same AWB)
    // Live tracking, filled by the automatic sync (services/delhivery.js syncTracking)
    state: String, // e.g. Awaiting pickup, In transit, Out for delivery, Delivered, Returning (RTO), Returned
    scan: String, // Delhivery's latest status text
    scanAt: Date,
    location: String,
    pickedUpAt: Date,
    rtoAt: Date,
    syncedAt: Date,
  },
}, { timestamps: true });

module.exports = defineModel('Order', orderSchema, { collection: 'orders' });
