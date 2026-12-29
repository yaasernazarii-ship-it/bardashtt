'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import ShamsiDateField from './ShamsiDateField';
import {
  CALL_RESULTS,
  CALL_RESULT_MAP,
  CALL_KIND_LABEL,
  CLOSED_RESULTS,
  NOTE_MAX,
  addDays,
  callStatus,
  fullDay,
  relativeDay,
  shortDay,
  tehranDayKey,
} from '@/lib/formCalls';

const dateTimeFmt = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: 'Asia/Tehran',
});
const createdFmt = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: 'Asia/Tehran',
});
const shortFmt = new Intl.DateTimeFormat('fa-IR', {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: 'Asia/Tehran',
});

// وضعیت پرداخت هر ثبت‌نام؛ فرم‌های رایگان ستون پرداخت ندارند.
const PAY_LABEL = {
  pending: 'در انتظار پرداخت',
  paid: 'پرداخت شد',
  canceled: 'لغو شد',
  failed: 'ناموفق',
};

// گزینه‌های میان‌بر تاریخ پیگیری (روز از امروز).
const FOLLOW_PRESETS = [
  { days: 1, label: 'فردا' },
  { days: 2, label: '۲ روز بعد' },
  { days: 3, label: '۳ روز بعد' },
  { days: 7, label: 'هفتهٔ بعد' },
  { days: 14, label: '۲ هفته بعد' },
];

const FILTERS = [
  { key: 'all', label: 'همه' },
  { key: 'none', label: 'بدون گزارش' },
  { key: 'due', label: 'پیگیری امروز/عقب‌افتاده' },
  { key: 'scheduled', label: 'در انتظار پیگیری' },
  { key: 'closed', label: 'بسته‌شده' },
];

function fieldText(value) {
  if (Array.isArray(value)) return value.join('، ');
  if (value === undefined || value === null || value === '') return '';
  return String(value);
}

function summaryFromCall(call) {
  if (!call) return null;
  return {
    kind: call.kind,
    result: call.result,
    nextFollowUpOn: call.nextFollowUpOn || null,
    createdAt: typeof call.createdAt === 'string' ? call.createdAt : new Date(call.createdAt).toISOString(),
  };
}

// صفحهٔ پاسخ‌ها: فهرست جمع‌وجور ثبت‌نام‌ها در یک ستون و پنل جزئیات/گزارش تماس
// در ستون دیگر. همه‌چیز در همین صفحه انجام می‌شود و بعد از هر تغییر، فهرست و
// خلاصهٔ وضعیت بلافاصله به‌روز می‌شوند.
export default function FormResponses({ formId, fields, responses, initialSelectedId = '' }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [todayKey] = useState(() => tehranDayKey());

  const [items, setItems] = useState(responses);
  useEffect(() => { setItems(responses); }, [responses]);

  const [selectedId, setSelectedId] = useState(() => (
    responses.some((r) => r.id === initialSelectedId) ? initialSelectedId : (responses[0]?.id || '')
  ));
  // فرم گزارش برای ثبت‌نام بدون گزارش همیشه باز است؛ برای ثبت‌نام گزارش‌شده
  // تا زدن «ثبت پیگیری» جمع می‌شود تا صفحه شلوغ نشود.
  const [composerOpen, setComposerOpen] = useState(() => {
    const first = responses.find((r) => r.id === initialSelectedId) || responses[0];
    return !first || !first.call;
  });
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  // گزارش‌های هر ثبت‌نام هنگام انتخاب بارگذاری می‌شوند تا صفحهٔ اولیه سبک بماند.
  const [logs, setLogs] = useState({}); // { [responseId]: { loading, error, list } }
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const [result, setResult] = useState('answered');
  const [note, setNote] = useState('');
  const [next, setNext] = useState(() => addDays(tehranDayKey(), 2));
  const [editing, setEditing] = useState(null); // گزارش در حال ویرایش
  const [composerError, setComposerError] = useState('');
  const [saving, setSaving] = useState(false);
  const noteRef = useRef(null);
  const composeRef = useRef(null);

  // داده‌های مشتق برای فهرست: نام، شماره، متن جست‌وجو و وضعیت پیگیری.
  const enriched = useMemo(() => {
    const phoneField = fields.find((f) => f.type === 'tel' || /(شماره|موبایل|تماس|تلفن)/.test(f.label || ''));
    const nameField = fields.find((f) => /(نام و نام خانوادگی|نام کامل|نام)/.test(f.label || ''))
      || fields.find((f) => f.type === 'text');
    return items.map((r) => {
      const data = r.data || {};
      const name = nameField ? fieldText(data[nameField.id]) : '';
      const phone = phoneField ? fieldText(data[phoneField.id]) : '';
      const search = [name, phone, ...fields.map((f) => fieldText(data[f.id]))].join(' ').toLowerCase();
      return { ...r, name, phone, search, status: callStatus(r.call, todayKey) };
    });
  }, [items, fields, todayKey]);

  const counts = useMemo(() => {
    const c = { all: enriched.length, none: 0, due: 0, scheduled: 0, closed: 0 };
    for (const r of enriched) {
      if (r.status.key === 'none') c.none += 1;
      else if (r.status.key === 'today' || r.status.key === 'overdue') c.due += 1;
      else if (r.status.key === 'scheduled') c.scheduled += 1;
      else c.closed += 1;
    }
    return c;
  }, [enriched]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter((r) => {
      if (filter === 'none' && r.status.key !== 'none') return false;
      if (filter === 'due' && r.status.key !== 'today' && r.status.key !== 'overdue') return false;
      if (filter === 'scheduled' && r.status.key !== 'scheduled') return false;
      if (filter === 'closed' && r.status.key !== 'closed' && r.status.key !== 'done') return false;
      if (q && !r.search.includes(q)) return false;
      return true;
    });
  }, [enriched, filter, query]);

  const selected = enriched.find((r) => r.id === selectedId) || null;
  const selectedLogs = logs[selectedId] || { loading: true, error: '', list: [] };

  const unread = items.filter((r) => !r.isRead).length;
  const unreported = items.filter((r) => !r.call).length;
  const hasPayment = items.some((r) => r.paymentStatus && r.paymentStatus !== 'none');

  function setItemCall(responseId, call) {
    setItems((prev) => prev.map((r) => (r.id === responseId ? { ...r, call } : r)));
  }

  function select(id) {
    setSelectedId(id);
    const target = items.find((r) => r.id === id);
    setComposerOpen(!target || !target.call);
    setEditing(null);
    setComposerError('');
    setResult('answered');
    setNote('');
    setNext(addDays(todayKey, 2));
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('r', id);
      window.history.replaceState(null, '', url.toString());
    } catch { /* تغییر آدرس اختیاری است */ }
  }

  async function markRead(id) {
    const target = items.find((r) => r.id === id);
    if (!target || target.isRead) return;
    // خوش‌بینانه در رابط کاربری؛ اگر درخواست نشد، دفعهٔ بعد دوباره خوانده می‌شود.
    setItems((prev) => prev.map((r) => (r.id === id ? { ...r, isRead: true } : r)));
    try {
      await fetch(`/api/admin/forms/${formId}/responses`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responseId: id }),
      });
    } catch { /* بی‌صدا */ }
  }

  // با انتخاب هر ثبت‌نام: گزارش‌هایش یک بار از سرور خوانده و «تازه» خوانده می‌شود.
  useEffect(() => {
    if (!selectedId) return;
    markRead(selectedId);
    // گزارش‌های موفق قبلاً آمده‌اند؛ حالت خطا دوباره تلاش می‌شود.
    if (logs[selectedId] && !logs[selectedId].error) return;
    let alive = true;
    setLogs((prev) => ({ ...prev, [selectedId]: { loading: true, error: '', list: [] } }));
    (async () => {
      try {
        const res = await fetch(`/api/admin/forms/${formId}/call-logs?responseId=${encodeURIComponent(selectedId)}`);
        const data = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!data.ok) {
          setLogs((prev) => ({ ...prev, [selectedId]: { loading: false, error: data.error || 'دریافت گزارش‌ها انجام نشد.', list: [] } }));
          return;
        }
        const list = Array.isArray(data.calls) ? data.calls : [];
        setLogs((prev) => ({ ...prev, [selectedId]: { loading: false, error: '', list } }));
        setItemCall(selectedId, summaryFromCall(list[0] || null));
        if (list.length === 0) setComposerOpen(true);
      } catch {
        if (alive) setLogs((prev) => ({ ...prev, [selectedId]: { loading: false, error: 'ارتباط با سرور برقرار نشد.', list: [] } }));
      }
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, formId]);

  async function markAllRead() {
    setError('');
    const res = await fetch(`/api/admin/forms/${formId}/responses`, { method: 'PATCH' });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) { setError(data.error || 'انجام نشد.'); return; }
    setItems((prev) => prev.map((r) => ({ ...r, isRead: true })));
  }

  async function removeResponse(id) {
    if (!window.confirm('این ثبت‌نام و همهٔ گزارش‌های تماسش حذف شود؟ این کار برگشت‌پذیر نیست.')) return;
    setError('');
    setBusyId(id);
    const res = await fetch(`/api/admin/forms/${formId}/responses?responseId=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    setBusyId('');
    if (!data.ok) { setError(data.error || 'حذف انجام نشد.'); return; }
    const idx = items.findIndex((r) => r.id === id);
    const remaining = items.filter((r) => r.id !== id);
    setItems(remaining);
    setLogs((prev) => { const copy = { ...prev }; delete copy[id]; return copy; });
    if (selectedId === id) {
      const fallback = remaining[Math.min(idx, remaining.length - 1)]?.id || remaining[0]?.id || '';
      setSelectedId(fallback);
    }
    startTransition(() => router.refresh());
  }

  function resetComposer() {
    setEditing(null);
    setResult('answered');
    setNote('');
    setNext(addDays(todayKey, 2));
    setComposerError('');
  }

  function pickResult(key) {
    setResult(key);
    if (CLOSED_RESULTS.has(key)) setNext(null);
    else if (!next) setNext(addDays(todayKey, 2));
  }

  function startEdit(c) {
    setEditing(c);
    setResult(c.result);
    setNote(c.note || '');
    setNext(c.nextFollowUpOn || null);
    setComposerError('');
    try { composeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch { /* اختیاری */ }
    try { noteRef.current?.focus(); } catch { /* اختیاری */ }
  }

  async function submitCall(e) {
    e.preventDefault();
    if (!selectedId || saving) return;
    if (!note.trim() && !next) {
      setComposerError('ثبت گزارش الزامی است؛ متن گزارش را بنویسید یا تاریخ پیگیری بعدی را انتخاب کنید.');
      try { noteRef.current?.focus(); } catch { /* اختیاری */ }
      return;
    }
    setSaving(true);
    setComposerError('');
    const payload = { result, note, nextFollowUpOn: next || null };
    try {
      const url = editing
        ? `/api/admin/forms/${formId}/call-logs/${encodeURIComponent(editing.id)}`
        : `/api/admin/forms/${formId}/call-logs`;
      if (!editing) payload.responseId = selectedId;
      const res = await fetch(url, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!data.ok) { setComposerError(data.error || 'ثبت گزارش انجام نشد.'); return; }
      const call = data.call;
      const current = logs[selectedId] || { loading: false, error: '', list: [] };
      const list = editing
        ? current.list.map((c) => (c.id === call.id ? call : c))
        : [call, ...current.list];
      setLogs((prev) => ({ ...prev, [selectedId]: { loading: false, error: '', list } }));
      // آخرین گزارش = جدیدترین ردیف خط زمانی (ردیف‌ها جدیدترین اول‌اند).
      setItems((prev) => prev.map((r) => (
        r.id === selectedId ? { ...r, isRead: true, call: summaryFromCall(list[0] || null) } : r
      )));
      resetComposer();
      setComposerOpen(false);
    } catch {
      setComposerError('ارتباط با سرور برقرار نشد.');
    } finally {
      setSaving(false);
    }
  }

  async function removeCall(callId) {
    if (!window.confirm('این گزارش حذف شود؟')) return;
    setComposerError('');
    try {
      const res = await fetch(`/api/admin/forms/${formId}/call-logs/${encodeURIComponent(callId)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!data.ok) { setComposerError(data.error || 'حذف گزارش انجام نشد.'); return; }
      const current = logs[selectedId] || { loading: false, error: '', list: [] };
      const list = current.list.filter((c) => c.id !== callId);
      setLogs((prev) => ({ ...prev, [selectedId]: { loading: false, error: '', list } }));
      setItemCall(selectedId, summaryFromCall(list[0] || null));
      if (list.length === 0) setComposerOpen(true);
      if (editing && editing.id === callId) resetComposer();
    } catch {
      setComposerError('ارتباط با سرور برقرار نشد.');
    }
  }

  if (responses.length === 0) {
    return <p className="fb-empty">هنوز پاسخی برای این فرم ثبت نشده است.</p>;
  }

  const nextIsPreset = (days) => next === addDays(todayKey, days);
  const firstReport = selectedLogs.list.length === 0 && !editing;
  const composerVisible = !selected.call || composerOpen || !!editing;

  return (
    <div className="fc" style={{ opacity: pending ? 0.7 : 1 }}>
      <div className="fc-topbar">
        <h2 className="fb-card__title">
          {responses.length.toLocaleString('fa-IR')} ثبت‌نام
          {unread ? <span className="fb-tabs__badge" style={{ marginInlineStart: 8 }}>{unread.toLocaleString('fa-IR')} تازه</span> : null}
        </h2>
        <div className="fc-topbar__tools">
          {unreported ? (
            <button type="button" className="fc-unrep-btn" onClick={() => setFilter('none')} title="نمایش ثبت‌نام‌های بدون گزارش">
              {unreported.toLocaleString('fa-IR')} بدون گزارش (الزامی)
            </button>
          ) : null}
          {unread ? (
            <button type="button" className="fb-btn fb-btn--ghost" onClick={markAllRead} disabled={pending}>همه خوانده شد</button>
          ) : null}
        </div>
      </div>

      {error ? <p className="fb-alert" role="alert">{error}</p> : null}

      <div className="fc-layout">
        {/* ستون فهرست */}
        <aside className="fc-side" aria-label="فهرست ثبت‌نام‌ها">
          <div className="fc-side__top">
            <input
              type="search"
              className="fc-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جست‌وجوی نام، شماره، دوره…"
              aria-label="جست‌وجو در ثبت‌نام‌ها"
            />
            <div className="fc-filters" role="group" aria-label="فیلتر وضعیت پیگیری">
              {FILTERS.map((f) => (
                <button
                  type="button"
                  key={f.key}
                  className={`fc-filter${filter === f.key ? ' is-active' : ''}`}
                  onClick={() => setFilter(f.key)}
                  aria-pressed={filter === f.key}
                >
                  {f.label}
                  <span className="fc-filter__n">{counts[f.key].toLocaleString('fa-IR')}</span>
                </button>
              ))}
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="fc-side__empty">
              {query.trim()
                ? 'موردی با این جست‌وجو پیدا نشد.'
                : filter === 'none'
                  ? 'همهٔ ثبت‌نام‌ها گزارش دارند؛ ثبت‌نام بدون گزارشی پیدا نشد.'
                  : 'در این وضعیت ثبت‌نامی نیست.'}
            </p>
          ) : (
            <ul className="fc-rows">
              {visible.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={`fc-row${r.id === selectedId ? ' is-active' : ''}${r.isRead ? '' : ' is-unread'}${r.call ? '' : ' is-unreported'}`}
                    onClick={() => select(r.id)}
                    aria-pressed={r.id === selectedId}
                  >
                    <span className="fc-row__top">
                      <span className="fc-row__name">{r.name || 'بدون نام'}</span>
                      {!r.isRead ? <span className="fc-dot" aria-label="پاسخ تازه" /> : null}
                      {!r.call ? (
                        <span className="fc-req">ثبت گزارش الزامی است</span>
                      ) : (
                        <span className={`fc-status fc-status--${r.status.key}`}>{r.status.label}</span>
                      )}
                    </span>
                    <span className="fc-row__meta">
                      {r.phone ? <span dir="ltr" className="fc-row__phone">{r.phone}</span> : null}
                      <span>{shortFmt.format(new Date(r.createdAt))}</span>
                      {hasPayment && r.paymentStatus && r.paymentStatus !== 'none' ? (
                        <span className={`fb-pay fb-pay--${r.paymentStatus}`}>{PAY_LABEL[r.paymentStatus] || r.paymentStatus}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* ستون جزئیات و گزارش تماس */}
        <section className="fc-detail" aria-label="جزئیات ثبت‌نام و گزارش تماس">
          {!selected ? (
            <p className="fc-empty">یکی از ثبت‌نام‌ها را از فهرست کنار انتخاب کنید.</p>
          ) : (
            <>
              <header className="fc-detail__head">
                <div className="fc-who">
                  <span className="fc-avatar" aria-hidden="true">{(selected.name || '؟').trim().charAt(0)}</span>
                  <div className="fc-who__text">
                    <h3 className="fc-who__name">{selected.name || 'بدون نام'}</h3>
                    <p className="fc-who__meta">
                      {selected.phone ? (
                        <a href={`tel:${selected.phone}`} className="fc-phone" dir="ltr">
                          <Icon name="phone" size={13} /> {selected.phone}
                        </a>
                      ) : null}
                      <span>ثبت‌نام: {createdFmt.format(new Date(selected.createdAt))}</span>
                    </p>
                  </div>
                </div>
                <div className="fc-detail__tools">
                  {!selected.call ? (
                    <span className="fc-req">ثبت گزارش الزامی است</span>
                  ) : (
                    <span className={`fc-status fc-status--${selected.status.key}`}>{selected.status.label}</span>
                  )}
                  <button
                    type="button"
                    className="fb-btn fb-btn--danger"
                    onClick={() => removeResponse(selected.id)}
                    disabled={busyId === selected.id}
                    aria-label="حذف ثبت‌نام"
                    title="حذف ثبت‌نام"
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </header>

              <dl className="fc-info">
                {fields.map((f) => {
                  const text = fieldText(selected.data?.[f.id]);
                  return (
                    <div className="fc-info__item" key={f.id}>
                      <dt>{f.label}</dt>
                      <dd>
                        {!text ? '—' : f.type === 'image' ? (
                          <a href={text} target="_blank" rel="noopener noreferrer" className="fb-img-link">مشاهدهٔ عکس</a>
                        ) : text}
                      </dd>
                    </div>
                  );
                })}
              </dl>

              <section className="fc-log" aria-label="گزارش تماس و پیگیری">
                <div className="fc-log__head">
                  <h3>گزارش تماس و پیگیری</h3>
                  <span className="fc-log__hint">
                    {editing ? 'در حال ویرایش یک گزارش' : firstReport ? 'گزارش بعدی به‌عنوان «تماس» ثبت می‌شود' : 'گزارش بعدی به‌عنوان «پیگیری» ثبت می‌شود'}
                  </span>
                  {selected.call && !composerVisible ? (
                    <button
                      type="button"
                      className="fb-btn fb-btn--ghost"
                      onClick={() => { setComposerOpen(true); setComposerError(''); }}
                    >
                      ثبت پیگیری
                    </button>
                  ) : null}
                </div>

                {!selected.call && !selectedLogs.loading ? (
                  <p className="fc-required" role="alert">ثبت گزارش برای این ثبت‌نام الزامی است.</p>
                ) : null}

                {composerVisible ? (
                <form className="fc-compose" onSubmit={submitCall} ref={composeRef}>
                  {editing ? (
                    <div className="fc-compose__editing">
                      <span>ویرایش گزارش {CALL_KIND_LABEL[editing.kind] || ''} — {dateTimeFmt.format(new Date(editing.createdAt))}</span>
                      <button type="button" className="fc-linkbtn" onClick={resetComposer}>انصراف</button>
                    </div>
                  ) : null}

                  <div className="fc-field">
                    <span className="fc-label">نتیجهٔ تماس</span>
                    <div className="fc-pills" role="group" aria-label="نتیجهٔ تماس">
                      {CALL_RESULTS.map((o) => (
                        <button
                          type="button"
                          key={o.key}
                          className={`fc-pill fc-pill--${o.tone}${result === o.key ? ' is-active' : ''}`}
                          onClick={() => pickResult(o.key)}
                          aria-pressed={result === o.key}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="fc-field">
                    <label className="fc-label" htmlFor="fc-note">گزارش تماس</label>
                    <textarea
                      id="fc-note"
                      ref={noteRef}
                      rows={2}
                      maxLength={NOTE_MAX}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="خلاصهٔ تماس: چه گفته شد، چه اقدامی انجام شد…"
                    />
                  </div>

                  <div className="fc-field">
                    <span className="fc-label">پیگیری بعدی</span>
                    <div className="fc-pills fc-pills--dates" role="group" aria-label="تاریخ پیگیری بعدی">
                      {FOLLOW_PRESETS.map((p) => {
                        const day = addDays(todayKey, p.days);
                        return (
                          <button
                            type="button"
                            key={p.days}
                            className={`fc-pill fc-pill--date${nextIsPreset(p.days) ? ' is-active' : ''}`}
                            onClick={() => setNext(day)}
                            aria-pressed={nextIsPreset(p.days)}
                          >
                            <b>{p.label}</b>
                            <small>{shortDay(day)}</small>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        className={`fc-pill fc-pill--date${next === null ? ' is-active' : ''}`}
                        onClick={() => setNext(null)}
                        aria-pressed={next === null}
                      >
                        <b>بدون پیگیری</b>
                        <small>پرونده بسته</small>
                      </button>
                    </div>
                    <div className="fc-customdate">
                      <span>یا تاریخ دلخواه</span>
                      <ShamsiDateField
                        value={next || ''}
                        onChange={(iso) => setNext(iso || null)}
                        label="انتخاب تاریخ پیگیری"
                        min={todayKey}
                      />
                    </div>
                  </div>

                  {composerError ? <p className="fb-alert" role="alert">{composerError}</p> : null}

                  <div className="fc-compose__foot">
                    <span className={`fc-nextsum${next ? '' : ' is-off'}`}>
                      {next
                        ? `پیگیری بعدی: ${fullDay(next)} (${relativeDay(next, todayKey)})`
                        : CLOSED_RESULTS.has(result)
                          ? 'پرونده با این نتیجه بسته می‌شود؛ پیگیری بعدی ندارد.'
                          : 'بدون پیگیری بعدی'}
                    </span>
                    <button type="submit" className="fb-btn fb-btn--solid" disabled={saving}>
                      {saving ? 'در حال ثبت…' : editing ? 'ذخیرهٔ ویرایش' : 'ثبت گزارش'}
                    </button>
                  </div>
                </form>
                ) : null}

                <div className="fc-timeline">
                  {selectedLogs.loading ? (
                    <p className="fc-loading">در حال بارگذاری گزارش‌ها…</p>
                  ) : selectedLogs.error ? (
                    <p className="fb-alert" role="alert">{selectedLogs.error}</p>
                  ) : selectedLogs.list.length === 0 ? (
                    <p className="fc-none">هنوز تماس یا پیگیری‌ای برای این ثبت‌نام ثبت نشده است.</p>
                  ) : (
                    <ol className="fc-events">
                      {selectedLogs.list.map((c) => {
                        const tone = CALL_RESULT_MAP[c.result]?.tone || 'muted';
                        const late = c.nextFollowUpOn && c.nextFollowUpOn < todayKey;
                        return (
                          <li key={c.id} className={`fc-event fc-event--${tone}`}>
                            <div className="fc-event__head">
                              <span className="fc-kind">{CALL_KIND_LABEL[c.kind] || c.kind}</span>
                              <span className={`fc-tag fc-tag--${tone}`}>{CALL_RESULT_MAP[c.result]?.label || c.result}</span>
                              <time className="fc-event__time" dateTime={c.createdAt}>{dateTimeFmt.format(new Date(c.createdAt))}</time>
                              {c.authorName ? <span className="fc-event__author">{c.authorName}</span> : null}
                              <span className="fc-event__tools">
                                <button type="button" onClick={() => startEdit(c)} aria-label="ویرایش گزارش" title="ویرایش گزارش">
                                  <Icon name="edit" size={13} />
                                </button>
                                <button type="button" className="danger" onClick={() => removeCall(c.id)} aria-label="حذف گزارش" title="حذف گزارش">
                                  <Icon name="trash" size={13} />
                                </button>
                              </span>
                            </div>
                            {c.note ? <p className="fc-event__note">{c.note}</p> : null}
                            <p className={`fc-event__next${late ? ' is-late' : ''}`}>
                              {c.nextFollowUpOn ? (
                                <>
                                  پیگیری بعدی: <b>{fullDay(c.nextFollowUpOn)}</b>
                                  <span> · {relativeDay(c.nextFollowUpOn, todayKey)}</span>
                                </>
                              ) : 'بدون پیگیری بعدی'}
                            </p>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              </section>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
