// Records each checkout step (and any error text) in Microsoft Clarity and Google Analytics,
// so we can see exactly where visitors stop. It never changes what the customer sees.
export const ckTrack = (step, detail) => {
  try {
    if (typeof window === 'undefined') return;
    const d = detail ? String(detail).slice(0, 100) : undefined;
    if (typeof window.clarity === 'function') {
      window.clarity('event', `ck_${step}`);
      if (d) window.clarity('set', 'ck_detail', d);
    }
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'checkout_step', { step, detail: d });
    }
  } catch (_) { /* tracking must never affect checkout */ }
};
