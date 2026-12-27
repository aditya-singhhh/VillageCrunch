/*
 * "Shipped within 12 hours" promise: orders placed before 10 AM (India time) on a
 * shipping day are handed to the courier the same day. Later orders ship the next
 * shipping day. Sundays are not shipping days (courier pickups at the kitchen don't run).
 */
export const CUTOFF_HOUR = 10; // 10 AM IST
const IST = 330 * 60000;
const SHIPS_ON = [1, 2, 3, 4, 5, 6]; // Mon..Sat (0 = Sunday)
const DAY = 24 * 3600 * 1000;

/** { when: 'today' | 'tomorrow' | weekday name, msLeft: ms until that day's cutoff, deadline: Date } */
export function shipCutoff(now = Date.now()) {
  const ist = new Date(now + IST); // read with getUTC* = India wall clock
  const midnight = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST; // real ms at IST 00:00
  for (let i = 0; i < 8; i += 1) {
    const dayStart = midnight + i * DAY;
    const cutoff = dayStart + CUTOFF_HOUR * 3600 * 1000;
    const dow = new Date(dayStart + IST).getUTCDay();
    if (!SHIPS_ON.includes(dow) || cutoff <= now) continue;
    const when = i === 0 ? 'today' : i === 1 ? 'tomorrow'
      : new Date(dayStart + IST).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' });
    return { when, msLeft: cutoff - now, deadline: new Date(cutoff) };
  }
  return null;
}

/** "2h 14m" / "45m" */
export function formatLeft(ms) {
  const m = Math.max(1, Math.ceil(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}
