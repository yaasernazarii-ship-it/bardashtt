'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';

const DIRECTION_LABEL = { incoming: 'ورودی', outgoing: 'خروجی' };
const STATUS_LABEL = { ringing: 'در حال زنگ', hangup: 'پایان‌یافته' };

function faDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fa-IR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function faDuration(call) {
  if (!call?.hangupAt || !call?.firstEventAt) return '';
  const sec = Math.max(0, Math.round((new Date(call.hangupAt) - new Date(call.firstEventAt)) / 1000));
  if (sec < 60) return `${sec.toLocaleString('fa-IR')} ثانیه`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toLocaleString('fa-IR')} دقیقه و ${s.toLocaleString('fa-IR')} ثانیه`;
}

function serviceLabel(service) {
  const trunks = (service.trunks || []).map((t) => t.number).filter(Boolean).join('، ');
  return trunks ? `سرویس ${service.serviceId} — خطوط: ${trunks}` : `سرویس ${service.serviceId}`;
}

export default function AdminCalls() {
  const [config, setConfig] = useState(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [configError, setConfigError] = useState('');
  const [configMsg, setConfigMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [exten, setExten] = useState('');
  const [copied, setCopied] = useState(false);

  const [quickPhone, setQuickPhone] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickMsg, setQuickMsg] = useState('');
  const [quickErr, setQuickErr] = useState('');

  const [calls, setCalls] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(40);
  const [callsLoading, setCallsLoading] = useState(true);
  const [callsError, setCallsError] = useState('');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [direction, setDirection] = useState('');
  const [status, setStatus] = useState('');
  const [callingId, setCallingId] = useState('');

  const requestSeq = useRef(0);

  const applyConfig = useCallback((next) => {
    setConfig(next);
    setServiceId(next?.serviceId || next?.services?.[0]?.serviceId || '');
    setExten(next?.exten || '');
  }, []);

  const loadConfig = useCallback(async () => {
    setConfigLoading(true);
    setConfigError('');
    try {
      const res = await fetch('/api/admin/calls/config', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'دریافت تنظیمات ناموفق بود.');
      applyConfig(data.config);
    } catch (err) {
      setConfigError(err.message || 'دریافت تنظیمات ناموفق بود.');
    } finally {
      setConfigLoading(false);
    }
  }, [applyConfig]);

  const loadCalls = useCallback(async (targetPage = page) => {
    const seq = ++requestSeq.current;
    setCallsLoading(true);
    setCallsError('');
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (direction) params.set('direction', direction);
      if (status) params.set('status', status);
      params.set('page', String(targetPage));
      const res = await fetch(`/api/admin/calls?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (seq !== requestSeq.current) return;
      if (!res.ok || !data.ok) throw new Error(data.error || 'دریافت تماس‌ها ناموفق بود.');
      setCalls(data.calls || []);
      setTotal(data.total || 0);
      setPageSize(data.pageSize || 40);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setCallsError(err.message || 'دریافت تماس‌ها ناموفق بود.');
    } finally {
      if (seq === requestSeq.current) setCallsLoading(false);
    }
  }, [page, q, direction, status]);

  useEffect(() => { loadConfig(); }, [loadConfig]);

  useEffect(() => {
    const t = setTimeout(() => { setQ(qInput.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [qInput]);

  useEffect(() => { loadCalls(page); }, [loadCalls, page]);

  // تماس‌های تازه را بدون بارگذاری دستی به‌روز نگه می‌دارد (فقط وقتی زبانه باز است).
  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadCalls(page);
      }
    }, 20000);
    return () => clearInterval(timer);
  }, [loadCalls, page]);

  const services = useMemo(() => (Array.isArray(config?.services) ? config.services : []), [config]);
  const currentService = services.find((s) => s.serviceId === serviceId) || services[0] || null;
  const extens = currentService?.extens || [];

  const onServiceChange = (nextId) => {
    setServiceId(nextId);
    const svc = services.find((s) => s.serviceId === nextId);
    const list = svc?.extens || [];
    setExten(list.some((e) => e.number === exten) ? exten : (list[0]?.number || ''));
  };

  const saveConfig = async () => {
    setSaving(true);
    setConfigError('');
    setConfigMsg('');
    try {
      const payload = { serviceId, exten };
      if (tokenInput.trim()) payload.token = tokenInput.trim();
      const res = await fetch('/api/admin/calls/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'ذخیرهٔ تنظیمات ناموفق بود.');
      applyConfig(data.config);
      setTokenInput('');
      setConfigMsg(tokenInput.trim() ? 'توکن بررسی و ذخیره شد و فهرست سرویس‌ها به‌روز شد.' : 'تنظیمات سرویس و داخلی ذخیره شد.');
    } catch (err) {
      setConfigError(err.message || 'ذخیرهٔ تنظیمات ناموفق بود.');
    } finally {
      setSaving(false);
    }
  };

  const copyWebhook = async () => {
    const url = config?.webhookUrl;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const quickCall = async (rawPhone, sourceId = '') => {
    const to = String(rawPhone || '').trim();
    if (!to) { setQuickErr('شمارهٔ مقصد را وارد کنید.'); return; }
    setQuickBusy(true);
    setCallingId(sourceId);
    setQuickErr('');
    setQuickMsg('');
    try {
      const res = await fetch('/api/admin/calls/smartcall', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'تماس سریع برقرار نشد.');
      setQuickMsg(data.message || 'درخواست تماس سریع ثبت شد.');
    } catch (err) {
      setQuickErr(err.message || 'تماس سریع برقرار نشد.');
    } finally {
      setQuickBusy(false);
      setCallingId('');
    }
  };

  const tokenReady = !!config?.tokenSet;
  const smartReady = tokenReady && !!config?.serviceId && !!config?.exten;

  return (
    <div className="calls-grid">
      {/* ── وضعیت اتصال و تنظیمات ── */}
      <section className="calls-card">
        <div className="calls-card__head">
          <h2 className="calls-card__title">اتصال به تلفنچی</h2>
          {configLoading ? (
            <span className="tag tag--dark">در حال دریافت…</span>
          ) : tokenReady ? (
            <span className="tag tag--green">
              توکن ثبت شده{config?.tokenSource === 'env' ? ' (تنظیمات سرور)' : ''}
            </span>
          ) : (
            <span className="tag tag--gold">توکن هنوز ثبت نشده</span>
          )}
        </div>

        <p className="fb-help" style={{ margin: '0 0 8px' }}>
          این آدرس را در پنل تلفنچی ثبت کنید تا تلفنچی رویداد تماس‌ها را به سایت بفرستد و توکن اختصاصی بسازد:
        </p>
        <div className="calls-url">
          <span style={{ flex: 1 }}>{config?.webhookUrl || '—'}</span>
          <button type="button" className="btn btn--sm btn--outline" onClick={copyWebhook} disabled={!config?.webhookUrl}>
            {copied ? 'کپی شد' : 'کپی آدرس'}
          </button>
        </div>

        <ol className="calls-steps">
          <li>در پنل تلفنچی به بخش «وب‌سرویس» بروید و زبانهٔ «تنظیمات مسیرها» را باز کنید.</li>
          <li>یک وب‌سرویس بسازید و در «آدرس وب‌سرویس» همین آدرس بالا را وارد کنید (سرویس تماس و داخلی را هم انتخاب کنید).</li>
          <li>ذخیره کنید؛ توکن به‌صورت خودکار ساخته می‌شود. توکن را کپی و در کادر زیر بچسبانید.</li>
          <li>پس از بررسی توکن، سرویس و داخلیِ دلخواه برای تماس سریع را انتخاب و ذخیره کنید.</li>
        </ol>

        <div className="calls-row-form">
          <input
            type="password"
            className="form-input"
            dir="ltr"
            autoComplete="off"
            placeholder="توکن وب‌سرویس تلفنچی (webservice-token)"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
          />
          <button type="button" className="btn btn--primary btn--sm" disabled={saving || (!tokenInput.trim() && !tokenReady)} onClick={saveConfig}>
            {saving ? 'در حال بررسی…' : (tokenInput.trim() || !tokenReady ? 'بررسی توکن و ذخیره' : 'به‌روزرسانی سرویس‌ها')}
          </button>
        </div>

        {services.length > 0 ? (
          <div className="calls-row-form">
            <select className="form-input" value={serviceId} onChange={(e) => onServiceChange(e.target.value)}>
              {services.map((svc) => (
                <option key={svc.serviceId} value={svc.serviceId}>{serviceLabel(svc)}</option>
              ))}
            </select>
            <select className="form-input" value={exten} onChange={(e) => setExten(e.target.value)}>
              <option value="">— انتخاب داخلی برای تماس سریع —</option>
              {extens.map((e) => (
                <option key={e.number} value={e.number}>
                  {e.number}{e.name ? ` — ${e.name}` : ''}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn--outline btn--sm" disabled={saving} onClick={saveConfig}>
              ذخیرهٔ سرویس و داخلی
            </button>
          </div>
        ) : null}

        {config?.updatedAt ? (
          <p className="fb-help" style={{ margin: '8px 0 0' }}>
            آخرین به‌روزرسانی تنظیمات: {faDate(config.updatedAt)}{config.updatedByName ? ` — ${config.updatedByName}` : ''}
          </p>
        ) : null}
        {configError ? <p className="form-error" role="alert" style={{ marginTop: 8 }}>{configError}</p> : null}
        {configMsg ? <p className="fb-help" style={{ marginTop: 8, color: '#0F766E' }}>{configMsg}</p> : null}
      </section>

      {/* ── تماس سریع ── */}
      <section className="calls-card">
        <div className="calls-card__head">
          <h2 className="calls-card__title">تماس سریع</h2>
          <span className="calls-item__meta">
            {smartReady
              ? `با داخلی ${config.exten} (سرویس ${config.serviceId})`
              : 'برای فعال شدن، ابتدا توکن و داخلی را در بخش بالا ذخیره کنید.'}
          </span>
        </div>
        <div className="calls-row-form" style={{ marginTop: 0 }}>
          <input
            type="tel"
            className="form-input"
            dir="ltr"
            placeholder="۰۹۱۲۱۲۳۴۵۶۷"
            value={quickPhone}
            onChange={(e) => setQuickPhone(e.target.value)}
          />
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={quickBusy || !smartReady}
            onClick={() => quickCall(quickPhone)}
          >
            <Icon name="phone" size={15} /> {quickBusy && callingId === '' ? 'در حال برقراری…' : 'تماس سریع'}
          </button>
        </div>
        <p className="fb-help" style={{ margin: '8px 0 0' }}>
          ابتدا داخلیِ انتخاب‌شده زنگ می‌خورد؛ وقتی گوشی را برداشتید، تماس به شمارهٔ مشتری وصل می‌شود.
        </p>
        {quickErr ? <p className="form-error" role="alert" style={{ marginTop: 8 }}>{quickErr}</p> : null}
        {quickMsg ? <p className="fb-help" style={{ marginTop: 8, color: '#0F766E' }}>{quickMsg}</p> : null}
      </section>

      {/* ── فهرست تماس‌ها ── */}
      <section className="calls-card">
        <div className="calls-card__head">
          <h2 className="calls-card__title">تماس‌های ثبت‌شده</h2>
          <span className="calls-item__meta">{total.toLocaleString('fa-IR')} تماس</span>
        </div>

        <div className="calls-filters">
          <input
            type="search"
            className="form-input calls-filters__search"
            placeholder="جست‌وجو با شماره یا شناسهٔ تماس…"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
          />
          <select className="form-input" value={direction} onChange={(e) => { setDirection(e.target.value); setPage(1); }}>
            <option value="">همهٔ جهت‌ها</option>
            <option value="incoming">ورودی</option>
            <option value="outgoing">خروجی</option>
          </select>
          <select className="form-input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">همهٔ وضعیت‌ها</option>
            <option value="ringing">در حال زنگ</option>
            <option value="hangup">پایان‌یافته</option>
          </select>
          <button type="button" className="btn btn--sm btn--outline" onClick={() => loadCalls(page)} disabled={callsLoading}>
            به‌روزرسانی
          </button>
        </div>

        {callsError ? <p className="form-error" role="alert">{callsError}</p> : null}

        {callsLoading && calls.length === 0 ? (
          <p className="fb-help">در حال دریافت تماس‌ها…</p>
        ) : calls.length === 0 ? (
          <p className="fb-help" style={{ margin: 0 }}>
            هنوز تماسی ثبت نشده است. پس از ثبت آدرس وب‌هوک در پنل تلفنچی، تماس‌های ورودی و خروجی اینجا نمایش داده می‌شوند.
          </p>
        ) : (
          <div className="calls-list">
            {calls.map((call) => {
              const match = call.match;
              const phone = call.customerPhone || (call.direction === 'incoming' ? call.src : call.dest);
              const canCall = smartReady && /^09\d{9}$/.test(phone || '');
              return (
                <div className="calls-item" key={call.id}>
                  <div className="calls-item__top">
                    <span className={`tag ${call.status === 'ringing' ? 'tag--gold' : 'tag--dark'}`}>
                      {STATUS_LABEL[call.status] || call.status}
                    </span>
                    <span className={`tag ${call.direction === 'incoming' ? 'tag--green' : 'tag--wine'}`}>
                      {DIRECTION_LABEL[call.direction] || call.direction}
                    </span>
                    <span className="calls-item__phone">{phone || '—'}</span>
                    <span className="calls-item__meta">{faDate(call.lastEventAt)}</span>
                    {faDuration(call) ? <span className="calls-item__meta">· مدت: {faDuration(call)}</span> : null}
                    {canCall ? (
                      <button
                        type="button"
                        className="btn btn--sm btn--outline"
                        style={{ marginInlineStart: 'auto' }}
                        disabled={quickBusy}
                        onClick={() => quickCall(phone, call.id)}
                      >
                        <Icon name="phone" size={14} /> {callingId === call.id ? 'در حال برقراری…' : 'تماس سریع'}
                      </button>
                    ) : null}
                  </div>

                  <div className="calls-item__meta">
                    از {call.src || '—'} به {call.dest || '—'}
                    {call.trunkNumber ? ` · خط ${call.trunkNumber}` : ''}
                    {call.trunkName ? ` (${call.trunkName})` : ''}
                    {call.eventsCount > 1 ? ` · ${call.eventsCount.toLocaleString('fa-IR')} رویداد` : ''}
                  </div>

                  {match && (match.user || match.enrollment || (match.responses && match.responses.length)) ? (
                    <div className="calls-item__match">
                      {match.user ? (
                        <span className="tag tag--green">
                          کاربر سایت: {match.user.name || match.user.username}
                          {match.user.deleted ? ' (بایگانی)' : ''}
                        </span>
                      ) : null}
                      {match.enrollment ? (
                        <span className="tag tag--gold">
                          ثبت‌نام دوره: {match.enrollment.name}{match.enrollment.courseTitle ? ` — ${match.enrollment.courseTitle}` : ''}
                        </span>
                      ) : null}
                      {(match.responses || []).map((r) => (
                        <Link key={r.id} href={`/dashboard/admin/forms/${r.formId}/responses?r=${r.id}`}>
                          <span className="tag tag--dark">پاسخ فرم «{r.formTitle}»</span>
                        </Link>
                      ))}
                    </div>
                  ) : phone ? (
                    <div className="calls-item__meta">در کاربران یا پاسخ‌های فرم ثبت‌شده‌ای با این شماره پیدا نشد.</div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {total > pageSize ? (
          <div className="calls-pager">
            <button type="button" className="btn btn--sm btn--ghost" disabled={page <= 1 || callsLoading} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              صفحهٔ قبل
            </button>
            <span>
              صفحهٔ {page.toLocaleString('fa-IR')} از {Math.max(1, Math.ceil(total / pageSize)).toLocaleString('fa-IR')}
            </span>
            <button type="button" className="btn btn--sm btn--ghost" disabled={page * pageSize >= total || callsLoading} onClick={() => setPage((p) => p + 1)}>
              صفحهٔ بعد
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
