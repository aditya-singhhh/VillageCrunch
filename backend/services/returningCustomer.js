const Order = require('../models/Order');
const User = require('../models/User');

const last10 = (p) => String(p || '').replace(/\D/g, '').slice(-10);
// Only a delivered order counts: a placed, booked or in-transit order (often cash on delivery)
// may still be refused or returned, so it must not unlock the repeat-customer discount.
const COUNTS = new Set(['delivered']);

/**
 * True when this shopper has had an earlier order delivered.
 * Matches the account, and also the phone number, so a customer who ordered from another
 * account (guest checkout, WhatsApp order) still counts.
 */
async function isReturningCustomer(userId) {
  if (!userId) return false;
  const mine = await Order.find({ user: userId });
  if (mine.some((o) => COUNTS.has(o.status))) return true;
  const user = await User.findById(userId);
  const phone = last10(user?.phone);
  if (phone.length !== 10) return false;
  const all = await Order.find({});
  return all.some((o) => COUNTS.has(o.status) && last10(o.shippingAddress?.phone) === phone);
}

module.exports = { isReturningCustomer };
