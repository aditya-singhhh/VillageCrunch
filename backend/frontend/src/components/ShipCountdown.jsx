import { useEffect, useState } from 'react';
import { shipCutoff, formatLeft } from '../utils/shipCutoff';

/** Live "Order in 2h 14m → shipped today" line. Re-renders every 30 seconds. */
export const useShipCutoff = () => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  return shipCutoff(now);
};

const ShipCountdown = ({ className = '', strongClass = 'font-semibold' }) => {
  const c = useShipCutoff();
  if (!c) return null;
  return (
    <span className={className}>
      Order in <strong className={strongClass}>{formatLeft(c.msLeft)}</strong> → shipped <strong className={strongClass}>{c.when}</strong>
    </span>
  );
};

export default ShipCountdown;
