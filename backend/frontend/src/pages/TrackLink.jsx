import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loader2, PackageSearch } from 'lucide-react';
import SEOHead from '../components/SEOHead';
import { trackByCode } from '../utils/api';
import { OrderCard } from './TrackOrder';

// Personal tracking link sent on WhatsApp: villagecrunch.in/t/<code>
// Opens straight to the customer's order, with nothing to type.
const TrackLink = () => {
  const { code } = useParams();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    trackByCode(code)
      .then((d) => { if (live) setOrders(d.orders || []); })
      .catch((e) => { if (live) setError(e.response?.data?.message || 'Could not look up the order right now. Please try again.'); });
    return () => { live = false; };
  }, [code]);

  const many = orders && orders.length > 1;
  return (
    <div className="container-page py-8 md:py-12">
      <SEOHead title="Your order - VillageCrunch" description="Track your VillageCrunch order." url={`/t/${code}`} noIndex />
      <div className="max-w-2xl">
        <h1 className="page-title flex items-center gap-2"><PackageSearch className="w-7 h-7" aria-hidden="true" /> {many ? 'Your orders' : 'Your order'}</h1>
        {many && <p className="mt-2 text-ink-soft">These orders are packed together in one parcel.</p>}

        {!orders && !error && (
          <p className="mt-6 flex items-center gap-2 text-ink-soft"><Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Looking up your order…</p>
        )}
        {error && (
          <div className="panel mt-6">
            <p role="alert" className="text-berry text-[15px]">{error}</p>
            <p className="mt-3 text-[15px]">You can also <Link to="/track" className="text-action underline underline-offset-4">track with your mobile number</Link>.</p>
          </div>
        )}
        {orders && orders.map((o) => <OrderCard key={o.orderNumber} o={o} />)}

        {orders && (
          <div className="panel mt-6 text-[15px]">
            <p className="font-semibold">Made fresh in our kitchen in Bihar.</p>
            <p className="mt-1 text-ink-soft">While you wait, have a look at our <Link to="/products" className="text-action underline underline-offset-4">thekua, makhana and sattu</Link>.</p>
          </div>
        )}
        <p className="mt-6 text-[15px] text-ink-soft">
          Need help? <Link to="/contact" className="text-action underline underline-offset-4">Message us</Link> and we will check your order.
        </p>
      </div>
    </div>
  );
};

export default TrackLink;
