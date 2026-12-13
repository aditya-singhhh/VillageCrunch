const mongoose = require('mongoose');
const { defineModel } = require('../db');

/**
 * One WhatsApp message the team sent from the business number via the Admin "WhatsApp Desk"
 * (one-tap wa.me link). Logged when the Send button is pressed; the team then marks how the
 * customer responded. Later, messages sent by the automation number can log here too.
 */
const waMessageSchema = new mongoose.Schema({
  phone: { type: String, required: true }, // 10 digits
  kind: { type: String, enum: ['lead', 'order', 'customer'], required: true },
  refId: String, // lead id or order id
  step: String, // template key, e.g. lead_1, order_shipped
  text: String,
  // sent -> replied | confirmed | reviewed | no_reply | wrong_number | opted_out ; skipped = not sent on purpose
  status: { type: String, default: 'sent' },
  sentAt: Date,
}, { timestamps: true });

module.exports = defineModel('WaMessage', waMessageSchema, { collection: 'wa_messages' });
