import { useEffect, useState } from 'react';
import { Bell, Mail, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { getOrderAlerts, testOrderAlert, saveAlertEmails } from '../utils/api';

/** Admin: set up instant phone alerts for new orders (ntfy app). */
const OrderAlertsCard = () => {
  const [info, setInfo] = useState(null);
  const [emails, setEmails] = useState('');
  const [saving, setSaving] = useState(false);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('vc-alerts-done') === '1'; } catch (_) { return false; } });
  useEffect(() => { getOrderAlerts().then((d) => { setInfo(d); setEmails((d.emails || []).join(', ')); }).catch(() => {}); }, []);
  if (!info) return null;

  const done = () => { try { localStorage.setItem('vc-alerts-done', '1'); } catch (_) { /* ignore */ } setHidden(true); };
  if (hidden) {
    return (
      <button onClick={() => setHidden(false)} className="mb-4 inline-flex items-center gap-1.5 text-sm text-action">
        <Bell className="w-4 h-4" /> Order alerts &amp; team emails
      </button>
    );
  }
  const test = async () => {
    const r = await testOrderAlert().catch(() => null);
    if (r?.ok) toast.success('Test alert sent. Check your phone.');
    else toast.error('Could not send the test alert.');
  };

  return (
    <div className="mb-6 rounded-lg border border-line bg-white p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold text-ink flex items-center gap-2"><Bell className="w-5 h-5 text-action" /> Get a phone alert for every new order</h2>
        <button onClick={done} className="icon-btn -mt-2 -mr-2" aria-label="Hide"><X className="w-5 h-5" /></button>
      </div>
      <ol className="mt-3 space-y-1.5 text-sm text-ink-soft list-decimal pl-5">
        <li>Install the free <b className="text-ink">ntfy</b> app (Play Store / App Store).</li>
        <li>On this phone, tap <a href={info.url} target="_blank" rel="noreferrer" className="text-action underline font-medium">Subscribe to order alerts</a>, or in the app tap <b>+</b> and enter this topic:</li>
      </ol>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="px-3 py-2 rounded-md bg-cream text-ink text-sm break-all select-all">{info.topic}</code>
        <button onClick={() => { navigator.clipboard?.writeText(info.topic); toast.success('Copied'); }} className="btn-secondary h-10 px-3 text-sm">Copy</button>
        <button onClick={test} className="btn-primary h-10 px-4 text-sm">Send test alert</button>
      </div>
      <p className="mt-2 text-xs text-ink-mute">Keep this topic private. Alerts show the amount, items and city only, never phone numbers or addresses.</p>

      <div className="mt-5 pt-4 border-t border-line">
        <h3 className="font-semibold text-ink flex items-center gap-2"><Mail className="w-5 h-5 text-action" /> Email updates</h3>
        <p className="mt-1 text-sm text-ink-soft">Every new order, and when the courier picks up, delivers or returns a parcel. Up to 5 addresses, separated by commas.</p>
        <div className="mt-2 flex flex-col sm:flex-row gap-2">
          <input value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="you@gmail.com, partner@gmail.com" className="input-field flex-1 h-10" inputMode="email" autoComplete="off" />
          <button disabled={saving} onClick={async () => {
            setSaving(true);
            try { const r = await saveAlertEmails(emails); setEmails(r.emails.join(', ')); toast.success('Saved'); }
            catch (e) { toast.error(e.response?.data?.message || 'Could not save'); }
            finally { setSaving(false); }
          }} className="btn-primary h-10 px-4 text-sm">Save</button>
        </div>
        {info.emailReady === false && <p className="mt-2 text-xs text-ink-mute">Sending is not switched on yet (the hello@ email password is missing on the server).</p>}
      </div>
    </div>
  );
};

export default OrderAlertsCard;
