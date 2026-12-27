const test = require('node:test');
const assert = require('node:assert/strict');

const at = (iso) => Date.parse(iso); // ISO with +05:30 offset

test('12-hour shipping cutoff: 10 AM IST, Mon-Sat', async () => {
  const { shipCutoff, formatLeft } = await import('../frontend/src/utils/shipCutoff.js');
  // Monday 28 Dec 2026, 07:46 IST -> ships today, 2h 14m left
  let c = shipCutoff(at('2026-12-28T07:46:00+05:30'));
  assert.equal(c.when, 'today');
  assert.equal(formatLeft(c.msLeft), '2h 14m');
  // Monday 10:30 IST -> ships tomorrow (Tuesday), 23h 30m left
  c = shipCutoff(at('2026-12-28T10:30:00+05:30'));
  assert.equal(c.when, 'tomorrow');
  assert.equal(formatLeft(c.msLeft), '23h 30m');
  // Saturday 2 Jan 2027 12:00 IST -> Sunday skipped, ships Monday
  c = shipCutoff(at('2027-01-02T12:00:00+05:30'));
  assert.equal(c.when, 'Monday');
  // Sunday 3 Jan 09:00 IST -> no Sunday shipping, ships tomorrow (Monday)
  c = shipCutoff(at('2027-01-03T09:00:00+05:30'));
  assert.equal(c.when, 'tomorrow');
  assert.equal(formatLeft(c.msLeft), '25h 00m');
  // late night UTC edge: 23:50 IST Monday -> tomorrow, 10h 10m
  c = shipCutoff(at('2026-12-28T23:50:00+05:30'));
  assert.equal(c.when, 'tomorrow');
  assert.equal(formatLeft(c.msLeft), '10h 10m');
});
