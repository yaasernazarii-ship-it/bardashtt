'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import ShamsiDateField from './ShamsiDateField';
import {
  KIND_LABEL,
  DOC_TYPE_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  PRIORITY_LABEL,
  COUNTERPARTY_TYPE_LABEL,
  formatShamsi,
  faDigits,
} from '@/lib/letters';

const STATUS_ORDER = ['draft', 'registered', 'in_progress', 'pending_signature', 'signed', 'dispatched', 'answered', 'archived', 'canceled'];
const PRIORITY_ORDER = ['low', 'normal', 'high', 'urgent'];

function BarRow({ label, count, total, tone }) {
  const pct = total ? Math.round((count / total) * 100) : 0;
  return (
    <div className="letters-report-row">
      <span className="letters-report-row__label">{label}</span>
      <span className="letters-report-row__bar">
        <span className={`letters-report-row__fill letters-report-row__fill--${tone || 'blue'}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="letters-report-row__count">{faDigits(count)} <small>({faDigits(pct)}٪)</small></span>
    </div>
  );
}

function Card({ label, value, tone, hint, href }) {
  const body = (
    <>
      <span className={`letters-stat__value${tone ? ` letters-stat__value--${tone}` : ''}`}>{faDigits(value ?? 0)}</span>
      <span className="letters-stat__label">{label}</span>
      {hint ? <span className="letters-report-card__hint">{hint}</span> : null}
    </>
  );
  return href ? (
    <Link href={href} className="letters-stat letters-report-card">
      {body}
    </Link>
  ) : (
    <div className="letters-stat letters-report-card">{body}</div>
  );
}

function sortCounts(rows, order) {
  const map = new Map((rows || []).map((r) => [r.key, r.count]));
  const keys = order && order.length ? order : [...map.keys()];
  const extra = [...map.keys()].filter((k) => !keys.includes(k));
  return [...keys, ...extra].filter((k) => map.has(k)).map((k) => ({ key: k, count: map.get(k) || 0 }));
}

const EMPTY_REPORT = {
  today: '',
  total: 0,
  byKind: [],
  byStatus: [],
  byDocType: [],
  byPriority: [],
  unitStats: [],
  counterparties: [],
  monthly: [],
  alerts: { overdueReferrals: 0, openReferrals: 0, pendingSignatures: 0, activeWorkflow: 0, followupsOpen: 0, archivedCount: 0 },
  rates: { answeredRate: 0, dispatchedRate: 0 },
};

export default function LettersReports() {
  const [report, setReport] = useState(EMPTY_REPORT);
  const [units, setUnits] = useState([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [unitId, setUnitId] = useState('');
  const [applied, setApplied] = useState({ from: '', to: '', unitId: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    if (applied.from) p.set('from', applied.from);
    if (applied.to) p.set('to', applied.to);
    if (applied.unitId) p.set('unitId', applied.unitId);
    return p.toString();
  }, [applied]);

  const load = useCallback(async (qs) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/letters/reports${qs ? `?${qs}` : ''}`);
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'بارگذاری گزارش‌ها ناموفق بود.');
      setReport({ ...EMPTY_REPORT, ...json });
    } catch (err) {
      setError(err?.message || 'بارگذاری گزارش‌ها ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(queryString);
  }, [load, queryString]);

  useEffect(() => {
    fetch('/api/admin/letters/units')
      .then((r) => r.json())
      .then((j) => { if (j?.ok) setUnits((j.items || []).filter((u) => u.active !== false)); })
      .catch(() => {});
  }, []);

  const applyFilter = (e) => {
    e.preventDefault();
    setApplied({ from, to, unitId });
  };

  const clearFilter = () => {
    setFrom('');
    setTo('');
    setUnitId('');
    setApplied({ from: '', to: '', unitId: '' });
  };

  const exportHref = `/api/admin/letters/reports/export${queryString ? `?${queryString}` : ''}`;

  const byKind = sortCounts(report.byKind, ['incoming', 'outgoing', 'internal']);
  const byStatus = sortCounts(report.byStatus, STATUS_ORDER);
  const byDocType = [...(report.byDocType || [])].sort((a, b) => b.count - a.count);
  const byPriority = sortCounts(report.byPriority, PRIORITY_ORDER);
  const total = report.total || 0;

  const maxUnit = Math.max(1, ...(report.unitStats || []).map((u) => u.count));
  const maxCounterparty = Math.max(1, ...(report.counterparties || []).map((c) => c.count));
  const maxMonth = Math.max(1, ...(report.monthly || []).map((m) => m.count));

  return (
    <div className="letters-wrap">
      <div className="letters-toolbar">
        <div>
          <h1 className="letters-title">گزارش‌ها و آمار نامه‌نگاری</h1>
          <p className="letters-sub">تصویر کلی از نامه‌های وارده، صادره و داخلی، بار کاری واحدها و موارد نیازمند پیگیری.</p>
        </div>
        <div className="letters-toolbar__actions">
          <Link href="/dashboard/admin/letters" className="btn btn--outline btn--sm">
            <Icon name="arrowLeft" size={14} /> فهرست نامه‌ها
          </Link>
          <a href={exportHref} className="btn btn--gold btn--sm" download>
            <Icon name="fileText" size={14} /> خروجی CSV
          </a>
        </div>
      </div>

      <form className="letters-filters" onSubmit={applyFilter}>
        <ShamsiDateField label="از تاریخ" value={from} onChange={setFrom} />
        <ShamsiDateField label="تا تاریخ" value={to} onChange={setTo} />
        <div className="form-group">
          <label className="form-label">واحد سازمانی</label>
          <select className="form-input" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">همهٔ واحدها</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div className="letters-filters__actions">
          <button type="submit" className="btn btn--gold btn--sm">
            <Icon name="check" size={14} /> اعمال فیلتر
          </button>
          {(from || to || unitId) ? (
            <button type="button" className="btn btn--outline btn--sm" onClick={clearFilter}>پاک کردن</button>
          ) : null}
        </div>
      </form>

      {error ? <p className="form-error">{error}</p> : null}
      {loading ? <p className="letters-note">در حال بارگذاری گزارش‌ها…</p> : null}

      <div className="letters-stats">
        <Card label="کل نامه‌ها" value={report.total} tone="dark" />
        <Card label="وارده" value={(report.byKind.find((x) => x.key === 'incoming') || {}).count || 0} tone="blue" href="/dashboard/admin/letters?kind=incoming" />
        <Card label="صادره" value={(report.byKind.find((x) => x.key === 'outgoing') || {}).count || 0} tone="green" href="/dashboard/admin/letters?kind=outgoing" />
        <Card label="داخلی" value={(report.byKind.find((x) => x.key === 'internal') || {}).count || 0} tone="gold" href="/dashboard/admin/letters?kind=internal" />
        <Card label="بایگانی‌شده" value={report.alerts.archivedCount} tone="dark" href="/dashboard/admin/letters?tab=archive" />
        <Card label="نرخ پاسخ‌دهی" value={`${faDigits(report.rates.answeredRate)}٪`} tone="green" />
        <Card label="نرخ ارسال/بایگانی" value={`${faDigits(report.rates.dispatchedRate)}٪`} tone="blue" />
      </div>

      <section className="letters-section">
        <div className="letters-section__head">
          <h2 className="letters-section__title">موارد نیازمند پیگیری</h2>
        </div>
        <div className="letters-grid letters-grid--4">
          <Card label="ارجاع‌های سررسید گذشته" value={report.alerts.overdueReferrals} tone={report.alerts.overdueReferrals ? 'red' : 'dark'} href="/dashboard/admin/letters?tab=assigned" />
          <Card label="ارجاع‌های باز" value={report.alerts.openReferrals} tone="gold" href="/dashboard/admin/letters?tab=assigned" />
          <Card label="امضاهای در انتظار" value={report.alerts.pendingSignatures} tone="gold" href="/dashboard/admin/letters?tab=pending" />
          <Card label="مراحل گردش کار فعال" value={report.alerts.activeWorkflow} tone="blue" />
          <Card label="پیگیری‌های باز" value={report.alerts.followupsOpen} tone="gold" />
        </div>
      </section>

      <div className="letters-grid letters-grid--2">
        <section className="letters-section">
          <h2 className="letters-section__title">تفکیک بر اساس نوع نامه</h2>
          {byKind.length === 0 ? <p className="letters-empty">داده‌ای موجود نیست.</p> : (
            <div className="letters-report-rows">
              {byKind.map((r) => (
                <BarRow key={r.key} label={KIND_LABEL[r.key] || r.key} count={r.count} total={total} tone={r.key === 'incoming' ? 'blue' : r.key === 'outgoing' ? 'green' : 'gold'} />
              ))}
            </div>
          )}
        </section>

        <section className="letters-section">
          <h2 className="letters-section__title">تفکیک بر اساس وضعیت</h2>
          {byStatus.length === 0 ? <p className="letters-empty">داده‌ای موجود نیست.</p> : (
            <div className="letters-report-rows">
              {byStatus.map((r) => (
                <BarRow key={r.key} label={STATUS_LABEL[r.key] || r.key} count={r.count} total={total} tone={STATUS_TONE[r.key] === 'muted' ? 'dark' : STATUS_TONE[r.key]} />
              ))}
            </div>
          )}
        </section>

        <section className="letters-section">
          <h2 className="letters-section__title">تفکیک بر اساس نوع سند</h2>
          {byDocType.length === 0 ? <p className="letters-empty">داده‌ای موجود نیست.</p> : (
            <div className="letters-report-rows">
              {byDocType.map((r) => (
                <BarRow key={r.key} label={DOC_TYPE_LABEL[r.key] || r.key} count={r.count} total={total} tone="blue" />
              ))}
            </div>
          )}
        </section>

        <section className="letters-section">
          <h2 className="letters-section__title">تفکیک بر اساس اولویت</h2>
          {byPriority.length === 0 ? <p className="letters-empty">داده‌ای موجود نیست.</p> : (
            <div className="letters-report-rows">
              {byPriority.map((r) => (
                <BarRow key={r.key} label={PRIORITY_LABEL[r.key] || r.key} count={r.count} total={total} tone={r.key === 'urgent' ? 'red' : r.key === 'high' ? 'gold' : r.key === 'low' ? 'dark' : 'blue'} />
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="letters-grid letters-grid--2">
        <section className="letters-section">
          <div className="letters-section__head">
            <h2 className="letters-section__title">بار کاری واحدهای سازمانی</h2>
          </div>
          {(report.unitStats || []).length === 0 ? <p className="letters-empty">داده‌ای موجود نیست.</p> : (
            <div className="letters-rows">
              {report.unitStats.map((u) => (
                <div className="letters-report-row" key={u.id}>
                  <span className="letters-report-row__label">{u.name}{u.code ? <small> ({faDigits(u.code)})</small> : null}</span>
                  <span className="letters-report-row__bar">
                    <span className="letters-report-row__fill letters-report-row__fill--blue" style={{ width: `${Math.round((u.count / maxUnit) * 100)}%` }} />
                  </span>
                  <span className="letters-report-row__count">{faDigits(u.count)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="letters-section">
          <div className="letters-section__head">
            <h2 className="letters-section__title">طرف‌های مکاتبهٔ پرتكرار</h2>
          </div>
          {(report.counterparties || []).length === 0 ? <p className="letters-empty">داده‌ای موجود نیست.</p> : (
            <div className="letters-rows">
              {report.counterparties.map((c) => (
                <div className="letters-report-row" key={c.id}>
                  <span className="letters-report-row__label">
                    {c.name}
                    <small> — {COUNTERPARTY_TYPE_LABEL[c.type] || c.type}</small>
                  </span>
                  <span className="letters-report-row__bar">
                    <span className="letters-report-row__fill letters-report-row__fill--gold" style={{ width: `${Math.round((c.count / maxCounterparty) * 100)}%` }} />
                  </span>
                  <span className="letters-report-row__count">{faDigits(c.count)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="letters-section">
        <h2 className="letters-section__title">روند ماهانهٔ نامه‌ها (۱۲ ماه اخیر)</h2>
        {(report.monthly || []).length === 0 ? <p className="letters-empty">داده‌ای موجود نیست.</p> : (
          <div className="letters-report-bars">
            {report.monthly.map((m) => (
              <div className="letters-report-bar" key={m.key} title={`${m.key}: ${m.count}`}>
                <span className="letters-report-bar__value">{faDigits(m.count)}</span>
                <span className="letters-report-bar__track">
                  <span className="letters-report-bar__fill" style={{ height: `${Math.max(4, Math.round((m.count / maxMonth) * 100))}%` }} />
                </span>
                <span className="letters-report-bar__label">{formatShamsi(`${m.key}-01`, { withDay: false }) || m.key}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
