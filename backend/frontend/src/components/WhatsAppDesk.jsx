import { useEffect, useMemo, useState } from 'react';
import { MessageCircle, RefreshCw, SkipForward, Pencil, Download, ChevronDown, ChevronUp, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { getDesk, logDeskMessage, setDeskMessageStatus, getDeskTimeline, saveDeskTemplates, getDeskCompose } from '../utils/api';
import { formatINR } from '../utils/format';

/**
 * WhatsApp Desk: who to message today from the business number, one tap to send, and a log of
 * what was sent to whom. Sending opens WhatsApp with the text ready; the team presses Send there.
 */
const TEST_PHONES = new Set(['9000000000', '6203009518', '7204999567']);
const STATUS = {
  sent: ['Sent', 'bg-blue-50 text-blue-800'],
  replied: ['Replied', 'bg-green-50 text-green-800'],
  confirmed: ['Confirmed', 'bg-green-50 text-green-800'],
  reviewed: ['Reviewed', 'bg-green-50 text-green-800'],
  no_reply: ['No reply', 'bg-amber-50 text-amber-800'],
  wrong_number: ['Wrong number', 'bg-red-50 text-red-800'],
  opted_out: ['Said no / STOP', 'bg-red-50 text-red-800'],
  skipped: ['Skipped', 'bg-gray-100 text-gray-600'],
};
const NEXT_STATUSES = ['replied', 'confirmed', 'reviewed', 'no_reply', 'wrong_number', 'opted_out'];
const LABEL = {
  order_delayed: 'Delay: sorry + ship date', order_delayed_cod: 'Delay COD: sorry + confirm', custom: 'Own message',
  order_confirm_cod: 'COD confirm', order_confirmed: 'Order confirmed', order_shipped: 'Shipped', order_review: 'Review ask',
  order_reorder: 'Reorder nudge', lead_1: 'Cart · touch 1', lead_2: 'Cart · touch 2', lead_3: 'Cart · touch 3',
};

const waLink = (phone, text) => `https://wa.me/91${phone}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
const when = (d) => {
  if (!d) return '';
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  if (m < 60) return `${Math.max(m, 1)} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};
const Chip = ({ status }) => {
  const [t, c] = STATUS[status] || [status, 'bg-gray-100 text-gray-600'];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${c}`}>{t}</span>;
};

/** vCard file of customers/leads so the phone's WhatsApp shows names (import on the phone). */
function downloadContacts(customers, leads, onlyNew) {
  let since = 0;
  try { since = onlyNew ? Number(localStorage.getItem('vc_desk_vcf_at')) || 0 : 0; } catch (_) { /* private mode */ }
  const card = (fn, phone, note) => `BEGIN:VCARD\nVERSION:3.0\nFN:${fn}\nN:${fn};;;;\nTEL;TYPE=CELL:+91${phone}\nNOTE:${note}\nEND:VCARD\n`;
  const safe = (s) => String(s || '').replace(/[,;\n\r]/g, ' ').replace(/\s+/g, ' ').trim();
  const rows = [];
  for (const c of customers) {
    if (TEST_PHONES.has(c.phone) || new Date(c.lastOrderAt).getTime() < since) continue;
    rows.push(card(`VC Customer ${safe(c.name) || c.phone.slice(-4)}`, c.phone, `${c.orders} order(s), ${formatINR(c.spent)}`));
  }
  for (const l of leads) {
    if (l.converted || TEST_PHONES.has(l.phone) || new Date(l.lastSeenAt).getTime() < since) continue;
    const d = new Date(l.lastSeenAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    rows.push(card(`VC Lead ${safe(l.name) || l.phone.slice(-4)} (${d})`, l.phone, `Left checkout ${d}${l.total ? `, cart ${formatINR(l.total)}` : ''}`));
  }
  if (!rows.length) { toast('No new contacts since the last download'); return; }
  const url = URL.createObjectURL(new Blob([rows.join('')], { type: 'text/vcard' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `villagecrunch-contacts-${new Date().toISOString().slice(0, 10)}.vcf` });
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  try { localStorage.setItem('vc_desk_vcf_at', String(Date.now())); } catch (_) { /* ignore */ }
  toast.success(`${rows.length} contact${rows.length === 1 ? '' : 's'} downloaded. Open the file on the WhatsApp phone and add them.`);
}

const Timeline = ({ phone }) => {
  const [rows, setRows] = useState(null);
  useEffect(() => { getDeskTimeline(phone).then(setRows).catch(() => setRows([])); }, [phone]);
  if (!rows) return <p className="text-sm text-ink-mute mt-2">Loading…</p>;
  if (!rows.length) return <p className="text-sm text-ink-mute mt-2">No messages sent yet.</p>;
  return (
    <ol className="mt-3 space-y-2 border-l-2 border-line pl-3">
      {rows.map((m) => (
        <li key={m._id} className="text-sm">
          <span className="text-ink-mute">{when(m.sentAt)}</span> · <span className="font-medium">{LABEL[m.step] || m.step || 'Message'}</span> <Chip status={m.status} />
        </li>
      ))}
    </ol>
  );
};

const QueueCard = ({ item, onDone }) => {
  const [text, setText] = useState(item.text);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const log = async (status) => {
    setBusy(true);
    try {
      await logDeskMessage({ kind: item.kind, refId: item.refId, phone: item.phone, step: item.step, text, status });
      onDone(item.key, status);
    } catch (e) { toast.error(e.response?.data?.message || 'Could not save'); }
    setBusy(false);
  };
  return (
    <li className="bg-white border border-line rounded-lg p-4">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <p className="font-semibold text-ink">{item.name || 'No name'} <span className="font-normal text-ink-soft tabular-nums">· +91 {item.phone}</span></p>
        <span className="rounded-full bg-desi-gold/15 text-desi-brown px-2 py-0.5 text-xs font-medium">{item.label}</span>
      </div>
      <p className="text-xs text-ink-mute mt-0.5">{item.reason}{item.orderNumber ? ` · #${item.orderNumber}` : ''} · due {when(item.dueAt)}</p>
      {editing ? (
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} className="mt-3 w-full rounded-lg border border-line p-3 text-sm" />
      ) : (
        <p className="mt-3 whitespace-pre-line text-sm text-ink-soft bg-paper rounded-lg p-3 border border-line">{text}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={waLink(item.phone, text)} target="_blank" rel="noreferrer" onClick={() => log('sent')}
          className={`btn-primary h-10 px-4 text-sm ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          <MessageCircle className="w-4 h-4" /> Send on WhatsApp
        </a>
        <button onClick={() => setEditing(!editing)} className="btn-secondary h-10 px-3 text-sm"><Pencil className="w-4 h-4" /> {editing ? 'Done editing' : 'Edit'}</button>
        <button onClick={() => log('skipped')} disabled={busy} className="h-10 px-3 text-sm text-ink-soft hover:text-ink inline-flex items-center gap-1"><SkipForward className="w-4 h-4" /> Skip</button>
      </div>
    </li>
  );
};

/** Pick a template for one person, see it filled in, edit, send in one tap. */
const Composer = ({ kind, refId, onClose }) => {
  const [data, setData] = useState(null);
  const [key, setKey] = useState('');
  const [text, setText] = useState('');
  useEffect(() => {
    getDeskCompose(kind, refId).then((d) => { setData(d); setKey(d.options[0]?.key || 'custom'); setText(d.options[0]?.text || ''); })
      .catch(() => { toast.error('Could not load templates'); onClose(); });
  }, [kind, refId]);
  if (!data) return <p className="text-sm text-ink-mute mt-3">Loading templates…</p>;
  const pick = (k) => { setKey(k); setText(k === 'custom' ? 'Namaste 🙏\n\n\n– Team VillageCrunch' : data.options.find((o) => o.key === k)?.text || ''); };
  const send = async () => {
    try { await logDeskMessage({ kind, refId, phone: data.phone, step: key, text }); toast.success('Logged. Press Send in WhatsApp.'); onClose(true); } catch (e) { toast.error(e.response?.data?.message || 'Could not save'); }
  };
  return (
    <div className="mt-3 rounded-lg border border-line bg-paper p-3">
      <label className="block text-sm font-medium text-ink">Message template
        <select value={key} onChange={(e) => pick(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-line bg-white px-2 text-sm">
          {data.options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          <option value="custom">Write my own</option>
        </select>
      </label>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} className="mt-2 w-full rounded-lg border border-line bg-white p-3 text-sm" />
      <div className="mt-2 flex flex-wrap gap-2">
        <a href={waLink(data.phone, text)} target="_blank" rel="noreferrer" onClick={send} className="btn-primary h-10 px-4 text-sm"><MessageCircle className="w-4 h-4" /> Send on WhatsApp</a>
        <button onClick={() => onClose()} className="h-10 px-3 text-sm text-ink-soft">Cancel</button>
      </div>
    </div>
  );
};

const PersonRow = ({ title, sub, meta, phone, compose, onSent, children }) => {
  const [open, setOpen] = useState(false);
  const [writing, setWriting] = useState(false);
  return (
    <li className="bg-white border border-line rounded-lg p-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-ink">{title} <span className="font-normal text-ink-soft tabular-nums">· +91 {phone}</span></p>
          <p className="text-sm text-ink-soft truncate">{sub}</p>
          <div className="text-xs text-ink-mute mt-0.5">{meta}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {compose && <button onClick={() => setWriting(!writing)} className="btn-primary h-10 px-3 text-sm"><MessageCircle className="w-4 h-4" /> Message</button>}
          <a href={waLink(phone)} target="_blank" rel="noreferrer" className="btn-secondary h-10 px-3 text-sm">Open chat</a>
          <button onClick={() => setOpen(!open)} className="h-10 px-3 text-sm text-action inline-flex items-center gap-1">
            History {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>
      {writing && compose && <Composer kind={compose.kind} refId={compose.refId} onClose={(sent) => { setWriting(false); if (sent && onSent) onSent(); }} />}
      {children}
      {open && <Timeline phone={phone} />}
    </li>
  );
};

const FOR_LABEL = { order: 'Customers (orders)', lead: 'Abandoned checkouts', any: 'Everyone' };
const newTemplate = () => ({ id: `t${Date.now().toString(36)}`, name: '', for: 'any', text: 'Namaste {name} 🙏\n\n\n– Team VillageCrunch' });

const TemplatesTab = ({ data, reload }) => {
  const [texts, setTexts] = useState(() => Object.fromEntries(data.templates.map((t) => [t.key, t.text])));
  const [custom, setCustom] = useState(() => data.custom || []);
  const [code, setCode] = useState(data.leadCode || '');
  const [shipBy, setShipBy] = useState(data.shipBy || '');
  const [saving, setSaving] = useState(false);
  const [showBuiltIn, setShowBuiltIn] = useState(false);
  const save = async () => {
    if (custom.some((c) => !c.text.trim())) { toast.error('A template is empty: add text or delete it'); return; }
    setSaving(true);
    try { await saveDeskTemplates({ templates: texts, leadCode: code, shipBy, custom }); toast.success('Templates saved'); reload(); } catch (e) { toast.error(e.response?.data?.message || 'Could not save'); }
    setSaving(false);
  };
  const edit = (i, patch) => setCustom(custom.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-soft">
        Fill-ins: <code>{'{name}'}</code> first name, <code>{'{item}'}</code> product, <code>{'{order}'}</code> order number, <code>{'{total}'}</code>,
        <code>{' {tracking}'}</code> tracking link, <code>{'{review}'}</code> review page, <code>{'{link}'}</code> product page, <code>{'{code}'}</code> discount code, <code>{'{shipBy}'}</code> ship date.
      </p>

      <section>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-ink">Your templates</h3>
          <button onClick={() => setCustom([newTemplate(), ...custom])} className="btn-secondary h-10 px-3 text-sm">+ Add template</button>
        </div>
        {custom.length === 0 && <p className="text-sm text-ink-mute mt-2">None yet. Add one for anything you send often: festival wishes, an offer, a restock note…</p>}
        <ul className="mt-3 space-y-3">
          {custom.map((c, i) => (
            <li key={c.id} className="bg-white border border-line rounded-lg p-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input value={c.name} onChange={(e) => edit(i, { name: e.target.value })} placeholder="Template name, e.g. Holi offer" className="flex-1 h-10 rounded-lg border border-line px-3 text-sm" />
                <select value={c.for} onChange={(e) => edit(i, { for: e.target.value })} className="h-10 rounded-lg border border-line px-2 text-sm" aria-label="Who it's for">
                  {Object.entries(FOR_LABEL).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select>
                <button onClick={() => setCustom(custom.filter((_, j) => j !== i))} className="h-10 px-3 text-sm text-red-700">Delete</button>
              </div>
              <textarea value={c.text} onChange={(e) => edit(i, { text: e.target.value })} rows={5} className="mt-2 w-full rounded-lg border border-line p-3 text-sm" />
            </li>
          ))}
        </ul>
      </section>

      <section className="grid sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium text-ink">Discount code (<code>{'{code}'}</code>)</span>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="mt-1 w-full h-10 rounded-lg border border-line px-3 text-sm" placeholder="CART100" />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-ink">Ship date (<code>{'{shipBy}'}</code>)</span>
          <input value={shipBy} onChange={(e) => setShipBy(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-line px-3 text-sm" placeholder="by Wednesday, 16 Dec" />
        </label>
      </section>

      <section>
        <button onClick={() => setShowBuiltIn(!showBuiltIn)} className="font-semibold text-ink inline-flex items-center gap-1">
          Built-in templates ({data.templates.length}) {showBuiltIn ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        <p className="text-xs text-ink-mute">Used by the Today list. Edit freely; clear a box to go back to the default.</p>
        {showBuiltIn && (
          <div className="mt-3 space-y-4">
            {data.templates.map((t) => (
              <label key={t.key} className="block">
                <span className="text-sm font-medium text-ink">{t.label}{t.edited && <span className="ml-2 text-xs text-ink-mute">(edited)</span>}</span>
                <textarea value={texts[t.key]} onChange={(e) => setTexts({ ...texts, [t.key]: e.target.value })} rows={6} className="mt-1 w-full rounded-lg border border-line p-3 text-sm" />
              </label>
            ))}
          </div>
        )}
      </section>

      <button onClick={save} disabled={saving} className="btn-primary h-11 px-5"><Check className="w-4 h-4" /> {saving ? 'Saving…' : 'Save templates'}</button>
    </div>
  );
};

const WhatsAppDesk = () => {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('today');
  const [leadFilter, setLeadFilter] = useState('open');
  const load = () => getDesk().then(setData).catch(() => setData({ queue: [], customers: [], leads: [], log: [], templates: [] }));
  useEffect(() => { load(); }, []);

  const leads = useMemo(() => (data?.leads || []).filter((l) => !TEST_PHONES.has(l.phone)), [data]);
  const customers = useMemo(() => (data?.customers || []).filter((c) => !TEST_PHONES.has(c.phone)), [data]);
  const names = useMemo(() => {
    const m = {};
    for (const c of customers) m[c.phone] = c.name;
    for (const l of leads) m[l.phone] = m[l.phone] || l.name;
    return m;
  }, [customers, leads]);

  if (!data) return <p className="text-ink-soft">Loading…</p>;

  const done = (key) => setData({ ...data, queue: data.queue.filter((q) => q.key !== key) });
  const setStatus = async (m, status) => {
    try { await setDeskMessageStatus(m._id, status); setData({ ...data, log: data.log.map((x) => (x._id === m._id ? { ...x, status } : x)) }); } catch (_) { toast.error('Could not update'); }
  };
  const leadShown = leads.filter((l) => (leadFilter === 'all' ? true
    : leadFilter === 'converted' ? l.converted
      : leadFilter === 'open' ? !l.converted && l.status !== 'opted_out'
        : l.status === leadFilter));

  const TABS = [['today', `Today (${data.queue.length})`], ['leads', `Abandoned checkouts (${leads.filter((l) => !l.converted && l.status !== 'opted_out').length})`],
    ['customers', `Customers (${customers.length})`], ['log', 'Sent log'], ['templates', 'Templates']];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {TABS.map(([k, t]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`h-10 px-4 rounded-full border text-sm font-medium ${tab === k ? 'bg-ink text-white border-ink' : 'bg-white border-line text-ink-soft'}`}>{t}</button>
        ))}
        <button onClick={load} className="h-10 px-3 inline-flex items-center gap-1 text-sm text-action"><RefreshCw className="w-4 h-4" /> Refresh</button>
      </div>

      {tab === 'today' && (
        <>
          <p className="text-sm text-ink-soft mb-4">
            Messages due today, most urgent first. <b>Send on WhatsApp</b> opens WhatsApp with the text ready (use the business number, 72049 99567); press Send there.
            Each person gets each message once. Abandoned checkouts get at most 3 friendly messages, 2+ days apart, and stop when they reply or order.
          </p>
          {data.queue.length === 0 ? <p className="text-ink-mute">All done for today. 🎉</p> : (
            <ul className="space-y-3">{data.queue.map((q) => <QueueCard key={q.key} item={q} onDone={done} />)}</ul>
          )}
        </>
      )}

      {tab === 'leads' && (
        <>
          <div className="flex flex-wrap gap-2 mb-3">
            {[['open', 'Not ordered yet'], ['converted', 'Ordered later'], ['opted_out', 'Said no'], ['all', 'All']].map(([k, t]) => (
              <button key={k} onClick={() => setLeadFilter(k)} className={`h-9 px-3 rounded-full border text-sm ${leadFilter === k ? 'bg-ink text-white border-ink' : 'bg-white border-line text-ink-soft'}`}>{t}</button>
            ))}
            <button onClick={() => downloadContacts([], leads, true)} className="h-9 px-3 text-sm text-action inline-flex items-center gap-1"><Download className="w-4 h-4" /> New leads as contacts</button>
          </div>
          <p className="text-sm text-ink-soft mb-3">Tap <b>Message</b> on anyone to pick a template (cart reminders 1–3), check it, and send.</p>
          {leadShown.length === 0 ? <p className="text-ink-mute">Nothing here.</p> : (
            <ul className="space-y-3">
              {leadShown.map((l) => (
                <PersonRow key={l._id} phone={l.phone} title={l.name || 'No name'} compose={{ kind: 'lead', refId: l._id }} onSent={load}
                  sub={`${(l.items || []).map((i) => `${i.name} × ${i.quantity}`).join(', ') || 'Cart not captured'}${l.total ? ` · ${formatINR(l.total)}` : ''}`}
                  meta={<>Left checkout {when(l.lastSeenAt)} · {l.source || 'web'} · messages sent: {l.touches}/3 {l.lastStatus && <Chip status={l.lastStatus} />} {l.converted && <Chip status="confirmed" />}</>} />
              ))}
            </ul>
          )}
        </>
      )}

      {tab === 'customers' && (
        <>
          <div className="flex flex-wrap gap-2 mb-3">
            <button onClick={() => downloadContacts(customers, [], true)} className="h-9 px-3 text-sm text-action inline-flex items-center gap-1"><Download className="w-4 h-4" /> New customers as contacts</button>
            <button onClick={() => downloadContacts(customers, leads, false)} className="h-9 px-3 text-sm text-ink-soft inline-flex items-center gap-1"><Download className="w-4 h-4" /> Everyone (customers + leads)</button>
          </div>
          <p className="text-sm text-ink-soft mb-3">Tap <b>Message</b> to pick a template for their latest order: confirmed, delay + ship date, shipped, review, reorder, or your own.</p>
          <ul className="space-y-3">
            {customers.map((c) => (
              <PersonRow key={c.phone} phone={c.phone} title={c.name || 'No name'} compose={c.lastOrderId ? { kind: 'order', refId: c.lastOrderId } : null} onSent={load}
                sub={`${c.orders} order${c.orders === 1 ? '' : 's'} · ${formatINR(c.spent)} · last order ${when(c.lastOrderAt)} (${c.lastStatus})`}
                meta={`Messages sent: ${c.messages}${c.lastMessageAt ? ` · last ${when(c.lastMessageAt)}` : ''}`} />
            ))}
          </ul>
        </>
      )}

      {tab === 'log' && (
        data.log.length === 0 ? <p className="text-ink-mute">Nothing sent yet.</p> : (
          <ul className="divide-y divide-line bg-white border border-line rounded-lg">
            {data.log.map((m) => (
              <li key={m._id} className="p-3 flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-ink"><b>{names[m.phone] || `+91 ${m.phone}`}</b> · {LABEL[m.step] || (m.step && m.step.startsWith('custom_') ? 'Your template' : m.step) || 'Message'} <Chip status={m.status} /></p>
                  <p className="text-xs text-ink-mute">{when(m.sentAt)} · +91 {m.phone}</p>
                </div>
                {m.status !== 'skipped' && (
                  <select value={NEXT_STATUSES.includes(m.status) ? m.status : ''} onChange={(e) => e.target.value && setStatus(m, e.target.value)}
                    className="h-9 rounded-lg border border-line px-2 text-sm" aria-label="What happened">
                    <option value="">What happened?</option>
                    {NEXT_STATUSES.map((s) => <option key={s} value={s}>{STATUS[s][0]}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
        )
      )}

      {tab === 'templates' && <TemplatesTab data={data} reload={load} />}
    </div>
  );
};

export default WhatsAppDesk;
