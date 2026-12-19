import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, PackageSearch, Truck, XCircle, ExternalLink } from 'lucide-react';
import SEOHead from '../components/SEOHead';
import { trackOrder } from '../utils/api';
import { formatINR } from '../utils/format';

// Where each order status sits on the customer's timeline
const STEPS = [
  { key: 'placed', label: 'Order placed' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'making', label: 'Being made & packed' },
  { key: 'shipped', label: 'On the way' },
  { key: 'delivered', label: 'Delivered' },
];
const stepIndex = (o) => {
  if (o.status === 'delivered') return 4;
  if (o.status === 'shipped') return 3;
  if (o.status === 'processing') return o.courier?.state && !/awaiting|manifest|pending/i.test(o.courier.state) ? 3 : 2;
  if (o.status === 'confirmed') return 1;
  return 0;
};
const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

export const OrderCard = ({ o }) => {
  const stopped = o.status === 'cancelled' || o.status === 'returned';
  const cur = stepIndex(o);
  return (
    <section className="panel mt-5" aria-label={`Order ${o.orderNumber}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-semibold break-all">Order {o.orderNumber}</h2>
        <p className="text-sm text-ink-mute">Placed {when(o.placedAt)}</p>
      </div>
      <p className="mt-1 text-ink-soft text-[15px]">
        {o.items.map((i) => `${i.name}${i.quantity > 1 ? ` × ${i.quantity}` : ''}`).join(', ')}
      </p>
      <p className="mt-1 text-[15px]">
        <span className="font-semibold tabular-nums">{formatINR(o.total)}</span>
        <span className="text-ink-mute"> · {o.payment === 'cod' ? (o.isPaid ? 'Cash on delivery, paid' : 'Cash on delivery') : 'Paid online'}</span>
      </p>

      {stopped ? (
        <p className="mt-4 flex items-center gap-2 font-semibold text-berry">
          <XCircle className="w-5 h-5" aria-hidden="true" />
          {o.status === 'cancelled' ? 'This order was cancelled.' : 'This parcel could not be delivered and is coming back to us. Message us and we will sort it out.'}
        </p>
      ) : (
        <ol className="mt-5 grid grid-cols-5 gap-1">
          {STEPS.map((st, i) => {
            const done = i <= cur;
            return (
              <li key={st.key} className="flex flex-col items-center text-center gap-2 relative">
                {i > 0 && <span className={`absolute top-4 right-1/2 w-full h-0.5 ${done ? 'bg-leaf' : 'bg-sand'}`} aria-hidden="true" />}
                <span className={`relative z-10 w-8 h-8 rounded-full inline-flex items-center justify-center ${done ? 'bg-leaf text-white' : 'bg-cream text-ink-mute'}`}>
                  {done ? <Check className="w-4 h-4" aria-hidden="true" /> : <span className="text-xs font-semibold">{i + 1}</span>}
                </span>
                <span className={`text-xs sm:text-sm leading-tight ${done ? 'font-semibold text-ink' : 'text-ink-mute'}`}>{st.label}</span>
              </li>
            );
          })}
        </ol>
      )}

      {o.courier && !stopped && (
        <div className="mt-5 rounded-lg bg-cream/60 p-3 text-[15px]">
          <p className="flex items-start gap-2">
            <Truck className="w-5 h-5 mt-0.5 shrink-0 text-ink-soft" aria-hidden="true" />
            <span>
              <span className="font-semibold">{o.courier.name}: {o.courier.state || 'Booked'}</span>
              {o.courier.location ? <span className="text-ink-soft"> · {o.courier.location}</span> : null}
              {o.courier.updatedAt ? <span className="block text-sm text-ink-mute">Last update {when(o.courier.updatedAt)}</span> : null}
              {o.courier.trackingNumber ? <span className="block text-sm">Tracking no. <span className="font-semibold tracking-wide select-all">{o.courier.trackingNumber}</span></span> : null}
            </span>
          </p>
          <a href={o.courier.trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-action underline underline-offset-4 min-h-[44px]">
            {o.courier.trackingNumber ? `Track this number on ${o.courier.name.replace(' Speed Post', '')}` : 'Detailed tracking on Delhivery'} <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
      )}
      {!o.courier && !stopped && o.status !== 'delivered' && (
        <p className="mt-5 text-[15px] text-ink-soft">We make every order fresh after you place it. Your courier tracking appears here as soon as it is packed and handed over.</p>
      )}
    </section>
  );
};

const TrackOrder = () => {
  const [phone, setPhone] = useState('');
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [orders, setOrders] = useState(null);
  const resultsRef = useRef(null);
  useEffect(() => { if (orders?.length) resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [orders]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setOrders(null);
    const digits = phone.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) { setError('Enter the 10-digit mobile number you used for the order.'); return; }
    if (ref.replace(/\D/g, '').length < 5) { setError('Enter your order number (or its last 5 digits) or the delivery PIN code.'); return; }
    setBusy(true);
    try {
      const data = await trackOrder(digits, ref.trim());
      setOrders(data.orders || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not look up the order right now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-page py-8 md:py-12">
      <SEOHead
        title="Track your order - VillageCrunch"
        description="Track your VillageCrunch thekua, makhana or sattu order with your mobile number and order number or PIN code."
        url="/track"
        breadcrumbs={[{ name: 'Home', url: '/' }, { name: 'Track your order', url: '/track' }]}
      />
      <div className="max-w-2xl">
        <h1 className="page-title flex items-center gap-2"><PackageSearch className="w-7 h-7" aria-hidden="true" /> Track your order</h1>
        <p className="mt-2 text-ink-soft">Enter the mobile number you used at checkout, and your order number or delivery PIN code.</p>

        <form onSubmit={submit} className="panel mt-6 grid gap-4" noValidate>
          <div>
            <label htmlFor="tr-phone" className="field-label">Mobile number</label>
            <input id="tr-phone" className="input-field" inputMode="numeric" autoComplete="tel" placeholder="10-digit mobile number"
              value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={16} />
          </div>
          <div>
            <label htmlFor="tr-ref" className="field-label">Order number or delivery PIN code</label>
            <input id="tr-ref" className="input-field" autoComplete="off" placeholder="e.g. ORD12345678901, last 5 digits, or 560078"
              value={ref} onChange={(e) => setRef(e.target.value)} maxLength={24} />
            <p className="mt-1 text-sm text-ink-mute">Your order number is on your order confirmation, starting with ORD.</p>
          </div>
          {error && <p role="alert" className="text-berry text-[15px]">{error}</p>}
          <button type="submit" className="btn-primary w-full sm:w-auto" disabled={busy}>
            {busy ? <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Looking up…</> : 'Track order'}
          </button>
        </form>

        <div ref={resultsRef} className="scroll-mt-24">{orders && orders.map((o) => <OrderCard key={o.orderNumber} o={o} />)}</div>

        <p className="mt-6 text-[15px] text-ink-soft">
          Need help? <Link to="/contact" className="text-action underline underline-offset-4">Message us</Link> and we will check your order.
        </p>
      </div>
    </div>
  );
};

export default TrackOrder;
