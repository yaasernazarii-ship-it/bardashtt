'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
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

const DIRECTION_LABEL = { incoming: 'ورودی', outgoing: 'خروجی' };
const STATUS_LABEL = { ringing: 'در حال زنگ', hangup: 'پایان‌یافته' };
const ROLE_LABEL = { member: 'عضو', student: 'هنرجو', filmmaker: 'فیلمساز', editor: 'ادیتور', admin: 'ادمین' };
const ENROLL_STATUS_LABEL = { submitted: 'در انتظار بررسی', approved: 'تأییدشده', rejected: 'ردشده' };
const PAY_LABEL = { pending: 'در انتظار پرداخت', paid: 'پرداخت شد', canceled: 'لغو شد', failed: 'ناموفق' };
const GENDER_LABEL = { male: 'مرد', female: 'زن' };

const FOLLOW_PRESETS = [
  { days: 1, label: 'فردا' },
  { days: 2, label: '۲ روز بعد' },
  { days: 3, label: '۳ روز بعد' },
  { days: 7, label: 'هفتهٔ بعد' },
  { days: 14, label: '۲ هفته بعد' },
];

const dateFmt = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: 'Asia/Tehran',
});
const fullDateFmt = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric', month: 'long', day: 'numeric',
  timeZone: 'Asia/Tehran',
});

function faDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return dateFmt.format(d);
}

function faDay(value) {
  if (!value) return '—';
  const text = String(value);
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T12:00:00Z` : text);
  if (Number.isNaN(d.getTime())) return text;
  return fullDateFmt.format(d);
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

function defaultComposer(todayKey) {
  return {
    result: 'answered',
    note: '',
    next: addDays(todayKey, 2),
    editingId: null,
    error: '',
    saving: false,
    open: false,
  };
}

function summaryOf(report) {
  if (!report) return null;
  return {
    kind: report.kind,
    result: report.result,
    nextFollowUpOn: report.nextFollowUpOn || null,
    createdAt: report.createdAt,
  };
}

function combinedSummary(reports, formReports) {
  const all = [...(reports || []), ...(formReports || [])]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return summaryOf(all[0] || null);
}

function MatchCard({ call }) {
  const match = call.match;
  if (!match) {
    return call.customerPhone ? (
      <div className="calls-item__nomatch">در کاربران، ثبت‌نام‌ها یا پاسخ‌های فرم، موردی با این شماره پیدا نشد.</div>
    ) : null;
  }
  const users = Array.isArray(match.users) ? match.users : [];
  const enrollments = Array.isArray(match.enrollments) ? match.enrollments : [];
  const responses = Array.isArray(match.responses) ? match.responses : [];
  if (!users.length && !enrollments.length && !responses.length) {
    return (
      <div className="calls-item__nomatch">در کاربران، ثبت‌نام‌ها یا پاسخ‌های فرم، موردی با این شماره پیدا نشد.</div>
    );
  }

  return (
    <div className="calls-match">
      {users.map((u) => (
        <div className="calls-match__card calls-match__card--user" key={`u-${u.id}`}>
          <div className="calls-match__head">
            {u.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={u.photoUrl} alt="" className="calls-user__photo" />
            ) : null}
            <div className="calls-match__titles">
              <span className="calls-match__kind">کاربر سایت</span>
              <strong className="calls-match__title">{u.name || u.username || 'بدون نام'}</strong>
            </div>
            <span className="tag tag--green">{ROLE_LABEL[u.role] || u.role || 'عضو'}</span>
            {u.deleted ? <span className="tag tag--dark">بایگانی‌شده</span> : null}
            {!u.deleted && u.active === false ? <span className="tag tag--wine">غیرفعال</span> : null}
            <Link href="/dashboard/admin" className="calls-match__link">صفحهٔ کاربران</Link>
          </div>
          <dl className="calls-kv">
            <div><dt>شماره</dt><dd dir="ltr">{u.phone || '—'}</dd></div>
            {u.contactPhone ? <div><dt>شمارهٔ تماس</dt><dd dir="ltr">{u.contactPhone}</dd></div> : null}
            {u.username ? <div><dt>نام کاربری</dt><dd dir="ltr">{u.username}</dd></div> : null}
            {u.city ? <div><dt>شهر</dt><dd>{u.city}</dd></div> : null}
            {u.company ? <div><dt>شرکت</dt><dd>{u.company}</dd></div> : null}
            {u.activityField ? <div><dt>حوزهٔ فعالیت</dt><dd>{u.activityField}</dd></div> : null}
            {u.nationalId ? <div><dt>کد ملی</dt><dd dir="ltr">{u.nationalId}</dd></div> : null}
            {u.birthDate ? <div><dt>تاریخ تولد</dt><dd>{faDay(u.birthDate)}</dd></div> : null}
            {u.gender ? <div><dt>جنسیت</dt><dd>{GENDER_LABEL[u.gender] || u.gender}</dd></div> : null}
            {u.createdAt ? <div><dt>عضویت در سایت</dt><dd>{faDate(u.createdAt)}</dd></div> : null}
          </dl>
        </div>
      ))}

      {enrollments.map((en) => (
        <div className="calls-match__card calls-match__card--enrollment" key={`e-${en.id}`}>
          <div className="calls-match__head">
            <div className="calls-match__titles">
              <span className="calls-match__kind">ثبت‌نام دوره / تست بازیگری</span>
              <strong className="calls-match__title">{en.name || 'بدون نام'}</strong>
            </div>
            <span className={`tag ${en.status === 'approved' ? 'tag--green' : en.status === 'rejected' ? 'tag--wine' : 'tag--gold'}`}>
              {ENROLL_STATUS_LABEL[en.status] || en.status || '—'}
            </span>
            <Link href="/dashboard/admin/enrollments" className="calls-match__link">صفحهٔ ثبت‌نام‌ها</Link>
          </div>
          <dl className="calls-kv">
            <div><dt>شماره</dt><dd dir="ltr">{en.phone || '—'}</dd></div>
            {en.courseTitle || en.courseKey ? (
              <div><dt>دوره</dt><dd>{en.courseTitle || en.courseKey}{en.courseTitle && en.courseKey ? ` (${en.courseKey})` : ''}</dd></div>
            ) : null}
            {en.actorType ? <div><dt>تیپ بازیگری</dt><dd>{en.actorType}</dd></div> : null}
            {en.createdAt ? <div><dt>تاریخ ثبت‌نام</dt><dd>{faDate(en.createdAt)}</dd></div> : null}
          </dl>
        </div>
      ))}

      {responses.map((r) => (
        <div className="calls-match__card calls-match__card--response" key={`r-${r.id}`}>
          <div className="calls-match__head">
            <div className="calls-match__titles">
              <span className="calls-match__kind">پاسخ فرم</span>
              <strong className="calls-match__title">{r.formTitle || 'فرم'}</strong>
            </div>
            {r.paymentStatus ? (
              <span className={`tag ${r.paymentStatus === 'paid' ? 'tag--green' : 'tag--gold'}`}>
                {PAY_LABEL[r.paymentStatus] || r.paymentStatus}
              </span>
            ) : null}
            {Array.isArray(r.reports) && r.reports.length ? (
              <span className="tag tag--green">
                گزارش‌شده ({r.reports.length.toLocaleString('fa-IR')})
              </span>
            ) : null}
            <Link
              href={`/dashboard/admin/forms/${r.formId}/responses?r=${encodeURIComponent(r.id)}`}
              className="calls-match__link"
            >
              مشاهدهٔ پاسخ
            </Link>
          </div>
          <div className="calls-match__meta">{faDate(r.createdAt)}</div>
          {Array.isArray(r.fields) && r.fields.length ? (
            <dl className="calls-kv">
              {r.fields.map((f, i) => (
                <div key={`${r.id}-f-${i}`}>
                  <dt>{f.label}</dt>
                  <dd>
                    {f.type === 'image' && /^https?:\/\//.test(f.value || '') ? (
                      <a href={f.value} target="_blank" rel="noopener noreferrer">مشاهدهٔ عکس</a>
                    ) : f.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export default function AdminCalls() {
  const [todayKey] = useState(() => tehranDayKey());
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
  const [unreportedTotal, setUnreportedTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(40);
  const [callsLoading, setCallsLoading] = useState(true);
  const [callsError, setCallsError] = useState('');
  const [listMsg, setListMsg] = useState('');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [direction, setDirection] = useState('');
  const [status, setStatus] = useState('');
  const [reportState, setReportState] = useState('');
  const [callingId, setCallingId] = useState('');

  // پیش‌نویس فرم گزارش هر تماس جدا نگه داشته می‌شود تا به‌روزرسانی خودکار فهرست
  // (هر ۲۰ ثانیه) چیزی را که کارشناس در حال نوشتن است پاک نکند.
  const [composers, setComposers] = useState({});

  const requestSeq = useRef(0);

  const getComposer = useCallback((callId) => (
    composers[callId] || defaultComposer(todayKey)
  ), [composers, todayKey]);

  const patchComposer = useCallback((callId, patch) => {
    setComposers((prev) => ({
      ...prev,
      [callId]: { ...(prev[callId] || defaultComposer(todayKey)), ...patch },
    }));
  }, [todayKey]);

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
      if (reportState) params.set('reportState', reportState);
      params.set('page', String(targetPage));
      const res = await fetch(`/api/admin/calls?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (seq !== requestSeq.current) return;
      if (!res.ok || !data.ok) throw new Error(data.error || 'دریافت تماس‌ها ناموفق بود.');
      setCalls(data.calls || []);
      setTotal(data.total || 0);
      setUnreportedTotal(data.unreportedTotal || 0);
      setPageSize(data.pageSize || 40);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setCallsError(err.message || 'دریافت تماس‌ها ناموفق بود.');
    } finally {
      if (seq === requestSeq.current) setCallsLoading(false);
    }
  }, [page, q, direction, status, reportState]);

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

  // ── گزارش تماس (الزامی برای هر تماس) ──

  const pickResult = (callId, key) => {
    const comp = getComposer(callId);
    const patch = { result: key, error: '' };
    if (CLOSED_RESULTS.has(key)) patch.next = null;
    else if (!comp.next) patch.next = addDays(todayKey, 2);
    patchComposer(callId, patch);
  };

  const startEdit = (call, report) => {
    patchComposer(call.id, {
      result: report.result,
      note: report.note || '',
      next: report.nextFollowUpOn || null,
      editingId: report.id,
      error: '',
      open: true,
    });
  };

  const cancelEdit = (call) => {
    patchComposer(call.id, {
      editingId: null,
      result: 'answered',
      note: '',
      next: addDays(todayKey, 2),
      error: '',
      open: call.reports && call.reports.length > 0,
    });
  };

  const submitReport = async (e, call) => {
    e.preventDefault();
    const comp = getComposer(call.id);
    if (comp.saving) return;
    setListMsg('');
    patchComposer(call.id, { saving: true, error: '' });
    const payload = { result: comp.result, note: comp.note, nextFollowUpOn: comp.next || null };
    const base = `/api/admin/calls/${encodeURIComponent(call.id)}/reports`;
    const url = comp.editingId ? `${base}/${encodeURIComponent(comp.editingId)}` : base;
    try {
      const res = await fetch(url, {
        method: comp.editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'ثبت گزارش انجام نشد.');
      const report = data.report;
      const hadOwnReports = !!(call.reports && call.reports.length);
      const hadFormReports = !!(call.formReports && call.formReports.length);
      const wasUnreported = !hadOwnReports && !hadFormReports;
      const editing = !!comp.editingId;
      setCalls((prev) => {
        const nextList = prev.map((c) => {
          if (c.id !== call.id) return c;
          const current = Array.isArray(c.reports) ? c.reports : [];
          const reports = editing
            ? current.map((r) => (r.id === report.id ? report : r))
            : [report, ...current];
          reports.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
          return {
            ...c,
            reports,
            hasReport: true,
            reportSummary: combinedSummary(reports, c.formReports || []),
          };
        });
        // در فیلتر «بدون گزارش» ردیفی که گزارش گرفت دیگر در این فهرست نمی‌ماند.
        if (reportState === 'none' && wasUnreported) {
          return nextList.filter((c) => c.id !== call.id);
        }
        return nextList;
      });
      if (!editing && wasUnreported) {
        setUnreportedTotal((n) => Math.max(0, n - 1));
        if (reportState === 'none') setTotal((n) => Math.max(0, n - 1));
      }
      patchComposer(call.id, { ...defaultComposer(todayKey), open: false });
      setListMsg('گزارش با موفقیت ذخیره شد.');
    } catch (err) {
      patchComposer(call.id, { saving: false, error: err.message || 'ثبت گزارش انجام نشد.' });
    }
  };

  const removeReport = async (call, reportId) => {
    if (!window.confirm('این گزارش حذف شود؟')) return;
    setListMsg('');
    try {
      const res = await fetch(`/api/admin/calls/${encodeURIComponent(call.id)}/reports/${encodeURIComponent(reportId)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'حذف گزارش انجام نشد.');
      const hadReports = !!((call.reports && call.reports.length) || (call.formReports && call.formReports.length));
      let becameEmpty = false;
      setCalls((prev) => {
        const nextList = prev.map((c) => {
          if (c.id !== call.id) return c;
          const reports = (c.reports || []).filter((r) => r.id !== reportId);
          const stillReported = reports.length > 0 || !!(c.formReports && c.formReports.length);
          becameEmpty = !stillReported;
          return {
            ...c,
            reports,
            hasReport: stillReported,
            reportSummary: combinedSummary(reports, c.formReports || []),
          };
        });
        if (reportState === 'reported' && becameEmpty) {
          return nextList.filter((c) => c.id !== call.id);
        }
        return nextList;
      });
      if (hadReports && becameEmpty) {
        setUnreportedTotal((n) => n + 1);
        if (reportState === 'reported') setTotal((n) => Math.max(0, n - 1));
      }
      const comp = getComposer(call.id);
      if (comp.editingId === reportId) {
        patchComposer(call.id, { editingId: null, error: '', open: !becameEmpty });
      }
    } catch (err) {
      patchComposer(call.id, { error: err.message || 'حذف گزارش انجام نشد.' });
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
          <span className="calls-item__meta">
            {total.toLocaleString('fa-IR')} تماس
            {unreportedTotal > 0 ? (
              <>
                {' · '}
                <button
                  type="button"
                  className="calls-unrep-btn"
                  onClick={() => { setReportState('none'); setPage(1); }}
                  title="نمایش تماس‌های بدون گزارش"
                >
                  {unreportedTotal.toLocaleString('fa-IR')} بدون گزارش
                </button>
              </>
            ) : null}
          </span>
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
          <select className="form-input" value={reportState} onChange={(e) => { setReportState(e.target.value); setPage(1); }}>
            <option value="">همهٔ گزارش‌ها</option>
            <option value="none">بدون گزارش</option>
            <option value="reported">گزارش‌شده</option>
          </select>
          <button type="button" className="btn btn--sm btn--outline" onClick={() => loadCalls(page)} disabled={callsLoading}>
            به‌روزرسانی
          </button>
        </div>

        {callsError ? <p className="form-error" role="alert">{callsError}</p> : null}
        {listMsg ? <p className="fb-help" role="status" style={{ color: '#0F766E' }}>{listMsg}</p> : null}

        {callsLoading && calls.length === 0 ? (
          <p className="fb-help">در حال دریافت تماس‌ها…</p>
        ) : calls.length === 0 ? (
          <p className="fb-help" style={{ margin: 0 }}>
            {reportState === 'none'
              ? 'همهٔ تماس‌ها گزارش دارند. تماس بدون گزارشی پیدا نشد.'
              : 'هنوز تماسی ثبت نشده است. پس از ثبت آدرس وب‌هوک در پنل تلفنچی، تماس‌های ورودی و خروجی اینجا نمایش داده می‌شوند.'}
          </p>
        ) : (
          <div className="calls-list">
            {calls.map((call) => {
              const phone = call.customerPhone || (call.direction === 'incoming' ? call.src : call.dest);
              const canCall = smartReady && /^09\d{9}$/.test(phone || '');
              const reports = Array.isArray(call.reports) ? call.reports : [];
              const formReports = Array.isArray(call.formReports) ? call.formReports : [];
              const hasReports = reports.length > 0 || formReports.length > 0;
              const comp = getComposer(call.id);
              const formOpen = !hasReports || comp.open || !!comp.editingId;
              const latest = call.reportSummary || combinedSummary(reports, formReports);
              const timeline = [
                ...reports.map((r) => ({ ...r, source: 'call' })),
                ...formReports.map((r) => ({ ...r, source: 'form' })),
              ].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
              const followStatus = latest ? callStatus(latest, todayKey) : null;
              const nextIsPreset = (days) => comp.next === addDays(todayKey, days);
              return (
                <div className={`calls-item${hasReports ? '' : ' calls-item--unreported'}`} key={call.id}>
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
                    {!hasReports ? <span className="calls-required-badge">ثبت گزارش الزامی است</span> : null}
                    {hasReports && followStatus ? (
                      <span className={`calls-follow calls-follow--${followStatus.key}`}>
                        {followStatus.label}
                      </span>
                    ) : null}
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

                  <MatchCard call={call} />

                  <section className="calls-report" aria-label="گزارش تماس و پیگیری">
                    <div className="calls-report__head">
                      <h3>گزارش تماس و پیگیری</h3>
                      <span className="calls-report__hint">
                        {comp.editingId
                          ? 'در حال ویرایش یک گزارش'
                          : hasReports
                            ? (reports.length > 0 ? 'ثبت پیگیری تازه برای این تماس' : 'گزارش این تماس در پاسخ فرم ثبت شده است')
                            : 'برای این تماس هنوز گزارشی ثبت نشده است'}
                      </span>
                      {hasReports && !formOpen ? (
                        <button
                          type="button"
                          className="btn btn--sm btn--outline"
                          onClick={() => patchComposer(call.id, { open: true })}
                        >
                          ثبت پیگیری
                        </button>
                      ) : null}
                    </div>

                    {hasReports ? (
                      <ol className="fc-events">
                        {timeline.map((rep) => {
                          const tone = CALL_RESULT_MAP[rep.result]?.tone || 'muted';
                          const late = rep.nextFollowUpOn && rep.nextFollowUpOn < todayKey;
                          const isForm = rep.source === 'form';
                          return (
                            <li key={`${isForm ? 'f' : 'c'}-${rep.id}`} className={`fc-event fc-event--${tone}`}>
                              <div className="fc-event__head">
                                <span className="fc-kind">{CALL_KIND_LABEL[rep.kind] || rep.kind}</span>
                                {isForm ? (
                                  <span className="fc-kind">گزارش پاسخ فرم · {rep.formTitle}</span>
                                ) : null}
                                <span className={`fc-tag fc-tag--${tone}`}>
                                  {CALL_RESULT_MAP[rep.result]?.label || rep.result}
                                </span>
                                <time className="fc-event__time" dateTime={rep.createdAt}>{faDate(rep.createdAt)}</time>
                                {rep.authorName ? <span className="fc-event__author">{rep.authorName}</span> : null}
                                {isForm ? (
                                  <Link
                                    href={`/dashboard/admin/forms/${rep.formId}/responses?r=${encodeURIComponent(rep.responseId)}`}
                                    className="calls-match__link"
                                  >
                                    مشاهدهٔ پاسخ
                                  </Link>
                                ) : (
                                  <span className="fc-event__tools">
                                    <button type="button" onClick={() => startEdit(call, rep)} aria-label="ویرایش گزارش" title="ویرایش گزارش">
                                      <Icon name="edit" size={13} />
                                    </button>
                                    <button type="button" className="danger" onClick={() => removeReport(call, rep.id)} aria-label="حذف گزارش" title="حذف گزارش">
                                      <Icon name="trash" size={13} />
                                    </button>
                                  </span>
                                )}
                              </div>
                              {rep.note ? <p className="fc-event__note">{rep.note}</p> : null}
                              <p className={`fc-event__next${late ? ' is-late' : ''}`}>
                                {rep.nextFollowUpOn ? (
                                  <>
                                    پیگیری بعدی: <b>{fullDay(rep.nextFollowUpOn)}</b>
                                    <span> · {relativeDay(rep.nextFollowUpOn, todayKey)}</span>
                                  </>
                                ) : 'بدون پیگیری بعدی'}
                              </p>
                            </li>
                          );
                        })}
                      </ol>
                    ) : null}

                    {formOpen ? (
                      <form className="fc-compose" onSubmit={(e) => submitReport(e, call)}>
                        {comp.editingId ? (
                          <div className="fc-compose__editing">
                            <span>در حال ویرایش گزارش ثبت‌شده — {faDate(reports.find((r) => r.id === comp.editingId)?.createdAt)}</span>
                            <button type="button" className="fc-linkbtn" onClick={() => cancelEdit(call)}>انصراف</button>
                          </div>
                        ) : null}

                        <div className="fc-field">
                          <span className="fc-label">نتیجهٔ تماس</span>
                          <div className="fc-pills" role="group" aria-label="نتیجهٔ تماس">
                            {CALL_RESULTS.map((o) => (
                              <button
                                type="button"
                                key={o.key}
                                className={`fc-pill fc-pill--${o.tone}${comp.result === o.key ? ' is-active' : ''}`}
                                onClick={() => pickResult(call.id, o.key)}
                                aria-pressed={comp.result === o.key}
                              >
                                {o.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="fc-field">
                          <label className="fc-label" htmlFor={`calls-note-${call.id}`}>گزارش تماس</label>
                          <textarea
                            id={`calls-note-${call.id}`}
                            rows={2}
                            maxLength={NOTE_MAX}
                            value={comp.note}
                            onChange={(e) => patchComposer(call.id, { note: e.target.value })}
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
                                  onClick={() => patchComposer(call.id, { next: day, error: '' })}
                                  aria-pressed={nextIsPreset(p.days)}
                                >
                                  <b>{p.label}</b>
                                  <small>{shortDay(day)}</small>
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              className={`fc-pill fc-pill--date${comp.next === null ? ' is-active' : ''}`}
                              onClick={() => patchComposer(call.id, { next: null, error: '' })}
                              aria-pressed={comp.next === null}
                            >
                              <b>بدون پیگیری</b>
                              <small>پرونده بسته</small>
                            </button>
                          </div>
                          <div className="fc-customdate">
                            <span>یا تاریخ دلخواه</span>
                            <ShamsiDateField
                              value={comp.next || ''}
                              onChange={(iso) => patchComposer(call.id, { next: iso || null, error: '' })}
                              label="انتخاب تاریخ پیگیری"
                              min={todayKey}
                            />
                          </div>
                        </div>

                        {comp.error ? <p className="fb-alert" role="alert">{comp.error}</p> : null}

                        <div className="fc-compose__foot">
                          <span className={`fc-nextsum${comp.next ? '' : ' is-off'}`}>
                            {comp.next
                              ? `پیگیری بعدی: ${fullDay(comp.next)} (${relativeDay(comp.next, todayKey)})`
                              : CLOSED_RESULTS.has(comp.result)
                                ? 'پرونده با این نتیجه بسته می‌شود؛ پیگیری بعدی ندارد.'
                                : 'بدون پیگیری بعدی'}
                          </span>
                          <button type="submit" className="fb-btn fb-btn--solid" disabled={comp.saving}>
                            {comp.saving ? 'در حال ثبت…' : comp.editingId ? 'ذخیرهٔ ویرایش' : hasReports ? 'ثبت پیگیری' : 'ثبت گزارش'}
                          </button>
                        </div>
                      </form>
                    ) : null}
                  </section>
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
