const mongoose = require('mongoose');
const { defineModel } = require('../db');

const settingsSchema = new mongoose.Schema({
  // Single document with a fixed id
  _id: { type: String, default: 'main' },

  // Pricing Settings - SIMPLIFIED TO MATCH FRONTEND
  pricing: {
    currency: {
      type: String,
      default: 'INR',
    },
    currencySymbol: {
      type: String,
      default: '₹',
    },
    taxRate: {
      type: Number,
      default: 5,
    },
    // Product prices are MRP, inclusive of GST; tax is shown but not added at checkout
    pricesIncludeTax: {
      type: Boolean,
      default: true,
    },
    shippingCharges: {
      standard: {
        rate: {
          type: Number,
          default: 50,
        },
        freeShippingThreshold: {
          type: Number,
          default: 500,
        },
        freeShippingEnabled: {
          type: Boolean,
          default: true,
        },
      },
      express: {
        rate: {
          type: Number,
          default: 100,
        },
        freeShippingThreshold: {
          type: Number,
          default: 1000,
        },
      },
      overnight: {
        rate: {
          type: Number,
          default: 200,
        },
        freeShippingThreshold: {
          type: Number,
          default: 2000,
        },
      },
    },
    codCharges: {
      type: Number,
      default: 25,
    },
    // Extra discount when paying online (UPI/card) instead of COD, on orders of at least prepaidMinOrder
    prepaidDiscount: { type: Number, default: 0 },
    prepaidMinOrder: { type: Number, default: 449 },
  },

  // Business Settings - SIMPLIFIED TO MATCH FRONTEND
  business: {
    companyName: {
      type: String,
      default: 'Premium Dry Fruits Store',
    },
    email: {
      type: String,
      default: 'info@premiumdryfruits.com',
    },
    phone: {
      type: String,
      default: '+91 9876543210',
    },
    address: {
      type: String,
      default: '123 Business District, Delhi, India',
    },
    gstNumber: {
      type: String,
      default: '07AAACH7409R1Z5',
    },
  },

  // Notifications - SIMPLIFIED TO MATCH FRONTEND
  // Phone alerts (ntfy topic is generated on first use)
  // Razorpay webhook signing secret (generated on first use, pasted into Razorpay dashboard)
  payments: {
    webhookSecret: String,
  },
  // Meta Conversions API (server-side Purchase events). The token is write-only from admin.
  metaCapi: {
    pixelId: String,
    token: String,
  },
  alerts: {
    ntfyTopic: String,
    emails: [String], // team inboxes that get new-order and courier-update emails
  },
  // WhatsApp Desk (Admin): edited message templates and the code offered to abandoned checkouts
  desk: {
    templates: [{ key: String, text: String }],
    leadCode: String,
    shipBy: String, // e.g. "by Wednesday, 16 Dec" for the delay message
    // Templates the team adds themselves; for: 'order' (customers), 'lead' (abandoned checkouts) or 'any'
    custom: [{ id: String, name: String, for: String, text: String }],
  },
  // WhatsApp Cloud API (automatic order updates). The token is write-only from admin.
  whatsapp: {
    phoneNumberId: String,
    wabaId: String,
    token: String,
    supportPhone: String, // shown in messages: where customers can WhatsApp you
    enabled: { type: Boolean, default: true },
  },
  // Shiprocket (courier booking). Password and token are write-only from admin.
  shiprocket: {
    email: String,
    password: String,
    pickupLocation: String, // nickname of the pickup address in Shiprocket, e.g. "Home"
    pickupPincode: String,
    token: String,
    tokenAt: Date,
  },

  // Delhivery One (direct courier booking). Token is write-only from admin.
  delhivery: {
    token: String,
    pickupLocation: String, // pickup location name exactly as in Delhivery One
    pickupPincode: String,
    staging: Boolean,
  },

  notifications: {
    orderConfirmation: {
      type: Boolean,
      default: true,
    },
    stockAlerts: {
      type: Boolean,
      default: true,
    },
    newUserWelcome: {
      type: Boolean,
      default: true,
    },
    promotionalEmails: {
      type: Boolean,
      default: true,
    },
  },

}, {
  timestamps: true,
});

// Ensure only one settings document exists
settingsSchema.statics.getSettings = async function() {
  let settings = await this.findOne({});
  if (!settings) {
    try {
      settings = new this({});
      await settings.save();
    } catch (err) {
      // Another instance created it first (fixed id => ALREADY_EXISTS): read theirs
      settings = await this.findOne({});
      if (!settings) throw err;
    }
  }
  return settings;
};

settingsSchema.statics.updateSettings = async function(updates) {
  let settings = await this.getSettings();
  Object.assign(settings, updates);
  return await settings.save();
};

module.exports = defineModel('Settings', settingsSchema, { collection: 'settings' });