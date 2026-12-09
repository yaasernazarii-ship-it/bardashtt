'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

// صفحهٔ «درخواست‌های همکاری»: فهرست ساخت‌یافتهٔ فرم همکاری صفحهٔ برداشت سینمای پارس.
// هر درخواست در صندوق پشتیبانی ذخیره می‌شود، ولی اینجا نام، موبایل، ایمیل، موضوع
// و متن جدا نمایش داده می‌شوند تا مدیر لازم نباشد یک تودهٔ متن را بخواند.

const dateFmt = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
});

const FILTERS = [
  { key: 'all', label: 'همه' },
  { key: 'unread', label: 'خوانده‌نشده' },
  { key: 'open', label: 'در انتظار بررسی' },
  { key: 'closed', label: 'بررسی‌شده' },
];

const fa = (n) => Number(n || 0).toLocaleString('fa-IR');

// دلیل شکست پیامک را به زبان کاربر پنل برمی‌گرداند.
function smsReason(reason) {
  const r = String(reason || '');
  if (r === 'not_configured') return 'خط پیامک پیکربندی نشده';
  if (r === 'invalid_phone') return 'شمارهٔ متقاضی معتبر نیست';
  if (r === 'empty') return 'متن خالی بود';
  if (r.includes('network')) return 'ارتباط با سرویس پیامک برقرار نشد';
  if (r) return 'سرویس پیامک ارسال را نپذیرفت';
  return 'نامشخص';
}

export default function AdminCooperation() {
  const [requests, setRequests] = useState([]);
  const [stats, setStats] = useState({ total: 0, unread: 0, open: 0, today: 0 });
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [drafts, setDrafts] = useState({});
  const [replyBusyId, setReplyBusyId] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/cooperation', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || 'دریافت درخواست‌ها ناموفق بود.');
      } else {
        setRequests(data.requests || []);
        setStats(data.stats || { total: 0, unread: 0, open: 0, today: 0 });
        setError('');
      }
    } catch {
      setError('ارتباط با سرور برقرار نشد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // هر ۳۰ ثانیه تازه می‌شود تا درخواست تازه بدون رفرش دستی دیده شود.
  useEffect(() => {
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  const patch = useCallback(async (id, payload) => {
    setBusyId(id);
    try {
      const res = await fetch('/api/admin/cooperation', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || 'تغییر وضعیت انجام نشد.');
        return;
      }
      setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, ...data.request } : r)));
      if (payload.status) load();
    } catch {
      setError('ارتباط با سرور برقرار نشد.');
    } finally {
      setBusyId('');
    }
  }, [load]);

  // باز کردن یک درخواست، آن را خوانده‌شده می‌کند.
  function toggle(id, unread) {
    const next = openId === id ? '' : id;
    setOpenId(next);
    if (next && unread) patch(id, { read: true });
  }

  // ارسال پاسخ: متن در رشتهٔ پشتیبانی ثبت می‌شود و با پیامک به موبایل متقاضی می‌رود.
  async function sendReply(r) {
    const body = (drafts[r.id] || '').trim();
    if (!body) return;
    if (!r.phone) {
      setError('این درخواست شمارهٔ موبایل ندارد؛ پاسخ را از راه ایمیل یا تلفن بدهید.');
      return;
    }
    const ok = window.confirm(`این پاسخ با پیامک به ${r.phone} ارسال شود؟\n\n${body}`);
    if (!ok) return;

    setReplyBusyId(r.id);
    setError('');
    try {
      const res = await fetch('/api/admin/cooperation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: r.id, body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || 'ارسال پاسخ انجام نشد.');
        return;
      }
      setDrafts((prev) => ({ ...prev, [r.id]: '' }));
      setRequests((prev) => prev.map((x) => (x.id === r.id ? { ...x, status: 'closed', unread: false, replied: true } : x)));
      setNotice(
        data.sms?.sent
          ? `پاسخ ثبت و با پیامک برای ${r.phone} ارسال شد.`
          : `پاسخ در پنل ثبت شد، ولی پیامک نرفت (${smsReason(data.sms?.reason)}). از راه تماس یا ایمیل پیگیری کنید.`
      );
      load();
    } catch {
      setError('ارتباط با سرور برقرار نشد.');
    } finally {
      setReplyBusyId('');
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return requests.filter((r) => {
      if (filter === 'unread' && !r.unread) return false;
      if (filter === 'open' && r.status !== 'open') return false;
      if (filter === 'closed' && r.status !== 'closed') return false;
      if (!q) return true;
      return [r.name, r.phone, r.email, r.subject, r.message].join(' ').toLowerCase().includes(q);
    });
  }, [requests, filter, query]);

  if (loading) return <p>در حال بارگذاری درخواست‌ها…</p>;

  return (
    <div className="admin-operation-page admin-bookings">
      {error ? <div className="alert alert--error" role="alert">{error}</div> : null}
      {notice ? (
        <div className="alert" role="status" style={{ background: '#dcfce7', color: '#166534', marginBottom: 12 }}>
          {notice}
        </div>
      ) : null}

      <div className="admin-stat-grid">
        <button type="button" className={`admin-stat ${filter === 'all' ? 'is-active' : ''}`} onClick={() => setFilter('all')}>
          <strong>{fa(stats.total)}</strong><span>همه درخواست‌ها</span>
        </button>
        <button type="button" className={`admin-stat admin-stat--warning ${filter === 'unread' ? 'is-active' : ''}`} onClick={() => setFilter('unread')}>
          <strong>{fa(stats.unread)}</strong><span>خوانده‌نشده</span>
        </button>
        <button type="button" className={`admin-stat ${filter === 'open' ? 'is-active' : ''}`} onClick={() => setFilter('open')}>
          <strong>{fa(stats.open)}</strong><span>در انتظار بررسی</span>
        </button>
        <button type="button" className={`admin-stat admin-stat--success ${filter === 'closed' ? 'is-active' : ''}`} onClick={() => setFilter('closed')}>
          <strong>{fa(stats.closed)}</strong><span>بررسی‌شده</span>
        </button>
      </div>
      <p className="fb-help" style={{ marginTop: -6 }}>
        امروز {fa(stats.today)} درخواست رسیده است.
      </p>

      <div className="admin-list-toolbar">
        <label className="admin-search">
          <span aria-hidden="true">⌕</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جست‌وجوی نام، موبایل، ایمیل، موضوع یا متن…" />
        </label>
        <span className="admin-list-toolbar__count">{fa(visible.length)} درخواست</span>
        <select className="form-input booking-filter" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="فیلتر وضعیت">
          {FILTERS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
        </select>
      </div>

      {visible.length === 0 ? (
        <div className="su-empty">
          {requests.length === 0 ? 'هنوز درخواست همکاری‌ای از این فرم ثبت نشده است.' : 'درخواستی مطابق فیلتر فعلی وجود ندارد.'}
        </div>
      ) : (
        <div className="booking-table">
          <div className="booking-table__head" aria-hidden="true">
            <span>متقاضی و موضوع</span><span>تماس</span><span>تاریخ ثبت</span><span>وضعیت</span><span>جزئیات</span>
          </div>
          {visible.map((r) => {
            const open = openId === r.id;
            const done = r.status === 'closed';
            return (
              <article key={r.id} className={`booking-row${open ? ' is-open' : ''}`}>
                <div className="booking-row__summary">
                  <button type="button" className="booking-row__identity" onClick={() => toggle(r.id, r.unread)} aria-expanded={open}>
                    <strong>
                      {r.unread ? <span className="tag tag--gold" style={{ marginInlineEnd: 6 }}>تازه</span> : null}
                      {r.name}
                    </strong>
                    <small>{r.subject || 'بدون موضوع'}</small>
                  </button>
                  <a className="booking-row__phone" href={`tel:${r.phone}`} dir="ltr">{r.phone || '—'}</a>
                  <time className="booking-row__date" dateTime={r.createdAt}>{dateFmt.format(new Date(r.createdAt))}</time>
                  <span className={`booking-status booking-status--${done ? 'done' : 'new'}`}>{done ? 'بررسی‌شده' : 'در انتظار'}</span>
                  <button type="button" className="booking-row__expand" onClick={() => toggle(r.id, r.unread)} aria-expanded={open} aria-label={open ? 'بستن جزئیات' : 'نمایش جزئیات'}>⌄</button>
                </div>

                {open ? (
                  <div className="booking-detail">
                    <section className="booking-detail__message">
                      <span>متن درخواست</span>
                      <p style={{ whiteSpace: 'pre-wrap' }}>{r.message || '—'}</p>
                    </section>

                    <section className="booking-detail__reply">
                      <div className="booking-current-reply">
                        <span>راه‌های تماس</span>
                        <p>
                          {r.phone ? <>موبایل: <a href={`tel:${r.phone}`} dir="ltr">{r.phone}</a><br /></> : null}
                          {r.email ? <>ایمیل: <a href={`mailto:${r.email}`} dir="ltr">{r.email}</a><br /></> : null}
                          موضوع: {r.subject || '—'}
                        </p>
                      </div>

                      <label className="form-label" htmlFor={`reply-${r.id}`}>
                        پاسخ به متقاضی — با پیامک به موبایلش ارسال می‌شود
                      </label>
                      <textarea
                        id={`reply-${r.id}`}
                        className="form-input"
                        rows={3}
                        maxLength={1500}
                        value={drafts[r.id] ?? ''}
                        onChange={(e) => setDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                        placeholder="مثلاً: با شما تماس می‌گیریم؛ لطفاً در ساعات اداری در دسترس باشید…"
                      />
                      <p className="fb-help" style={{ marginTop: 6 }}>
                        متن پاسخ در پنل هم ثبت می‌شود و همان لحظه با پیامک برای متقاضی می‌رود.
                      </p>
                      <div className="booking-detail__actions" style={{ marginTop: 10 }}>
                        <button
                          type="button"
                          className="btn btn--dark btn--sm"
                          disabled={replyBusyId === r.id || !(drafts[r.id] || '').trim() || !r.phone}
                          onClick={() => sendReply(r)}
                        >
                          {replyBusyId === r.id ? 'در حال ارسال…' : 'ثبت پاسخ و ارسال پیامک'}
                        </button>
                        <a className="btn btn--outline btn--sm" href="/dashboard/admin/support">مشاهدهٔ رشته در پشتیبانی</a>
                      </div>
                      {!r.phone ? (
                        <p className="fb-help" style={{ color: '#B91C1C' }}>
                          این درخواست موبایل ندارد؛ پاسخ پیامکی ممکن نیست.
                        </p>
                      ) : null}
                    </section>

                    <div className="booking-detail__actions">
                      {r.phone ? <a className="btn btn--outline btn--sm" href={`tel:${r.phone}`}>تماس</a> : null}
                      {r.phone ? (
                        <a className="btn btn--outline btn--sm" href={`https://wa.me/98${String(r.phone).replace(/^0/, '')}`} target="_blank" rel="noopener noreferrer">واتساپ</a>
                      ) : null}
                      <a className="btn btn--outline btn--sm" href="/dashboard/admin/support">پاسخ در پشتیبانی</a>
                      {done ? (
                        <button type="button" className="btn btn--ghost btn--sm" disabled={busyId === r.id} onClick={() => patch(r.id, { status: 'open' })}>
                          بازگرداندن به انتظار
                        </button>
                      ) : (
                        <button type="button" className="btn btn--dark btn--sm" disabled={busyId === r.id} onClick={() => patch(r.id, { status: 'closed' })}>
                          بررسی شد
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
