// Personal tracking links: villagecrunch.in/t/<code>
// The code is random and unguessable, so the link alone shows that one order's
// status (never name, address or phone), with nothing for the customer to type.
const crypto = require('crypto');

const SITE = process.env.SITE_URL || 'https://villagecrunch.in';
const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'; // no 0/o/1/l, easy to read aloud

function generate(len = 10) {
  const bytes = crypto.randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[bytes[i] % ALPHABET.length];
  return s;
}

const isCode = (c) => typeof c === 'string' && /^[a-z2-9]{8,16}$/.test(c);
const url = (code) => (code ? `${SITE}/t/${code}` : '');

/** Give the order a code if it has none. Saves only when something changed. */
async function ensure(order) {
  if (!order) return '';
  if (!order.trackCode) {
    order.trackCode = generate();
    if (typeof order.save === 'function') await order.save();
  }
  return order.trackCode;
}

module.exports = { generate, ensure, url, isCode };
