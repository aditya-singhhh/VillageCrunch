import { useEffect, useState } from 'react';
import { getSettings } from '../utils/api';

// Start from settings baked into the page at build time (or the last ones this browser saw),
// so prices render right away; the live settings still load once in the background.
const KEY = 'vc_settings';
const initial = (() => {
  try {
    const el = typeof document !== 'undefined' && document.getElementById('vc-settings');
    if (el) return JSON.parse(el.textContent);
  } catch { /* ignore */ }
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
})();

let cached = null;
let shown = initial;
let inflight = null;

/** Public store settings (shipping threshold, tax, COD). Cached for the session. */
export default function useStoreSettings() {
  const [settings, setSettings] = useState(cached || shown);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    inflight = inflight || getSettings().then((s) => {
      cached = s; shown = s;
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
      return s;
    }).catch(() => null);
    inflight.then((s) => { if (alive && s) setSettings(s); });
    return () => { alive = false; };
  }, []);
  const standard = settings?.pricing?.shippingCharges?.standard;
  return {
    settings,
    freeShippingThreshold: standard?.freeShippingThreshold || 0,
    shippingRate: standard?.rate,
    codCharges: settings?.pricing?.codCharges || 0,
    phone: settings?.business?.phone,
  };
}
