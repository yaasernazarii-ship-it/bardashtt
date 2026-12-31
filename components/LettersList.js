'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import {
  KIND_LABEL,
  DOC_TYPE_LABEL,
  DOC_TYPES,
  STATUS_LABEL,
  STATUS_TONE,
  STATUSES,
  PRIORITY_LABEL,
  PRIORITIES,
  CONFIDENTIALITY_LABEL,
  LETTER_KINDS,
  formatShamsi,
  faDigits,
  tehranDateKey,
} from '@/lib/letters';

const TABS = [
  { key: 'all', label: 'همهٔ نامه‌ها' },
  { key: 'incoming', label: 'وارده' },
  { key: 'outgoing', label: 'صادره' },
  { key: 'internal', label: 'داخلی' },
  { key: 'drafts', label: 'پیش‌نویس‌ها' },
  { key: 'pending', label: 'در انتظار من' },
  { key: 'assigned', label: 'ارجاع به من' },
  { key: 'archive', label: 'بایگانی' },
];

function statTone(tone) {
  return `letters-tag letters-tag--${tone || 'muted'}`;
}

function StatCard({ label, value, tone, active, onClick }) {
  return (
    <button type="button" className={`letters-stat${active ? ' is-active' : ''}`} onClick={onClick}>
      <span className={`letters-stat__value ${tone ? `letters-stat__value--${tone}` : ''}`}>{faDigits(value ?? 0)}</span>
      <span className="letters-stat__label">{label}</span>
    </button>
  );
}

function LetterRow({ item }) {
  const c = item.counts || {};
  const counts = [];
  if (c.attachments) counts.push({ icon: 'package', label: `${faDigits(c.attachments)} پیوست` });
  if (c.referrals) counts.push({ icon: 'arrowLeft', label: `${faDigits(c.referrals)} ارجاع` });
  if (c.signatures) counts.push({ icon: 'edit', label: `${faDigits(c.signatures)} امضا` });
  if (c.recipients) counts.push({ icon: 'users', label: `${faDigits(c.recipients)} گیرنده` });
  if (c.notes) counts.push({ icon: 'chat', label: `${faDigits(c.notes)} یادداشت` });

  const parties = [];
  if (item.kind === 'incoming') {
    if (item.senderName || item.senderOrg) parties.push(`فرستنده: ${[item.senderName, item.senderOrg].filter(Boolean).join(' — ')}`);
    if (item.counterparty?.name) parties.push(item.counterparty.name);
  } else {
    if (item.recipientName || item.recipientOrg) parties.push(`گیرنده: ${[item.recipientName, item.recipientOrg].filter(Boolean).join(' — ')}`);
    if (item.counterparty?.name) parties.push(item.counterparty.name);
  }
  if (item.sourceUnit?.name && item.targetUnit?.name) parties.push(`${item.sourceUnit.name} ← ${item.targetUnit.name}`);
  else if (item.sourceUnit?.name && item.kind === 'internal') parties.push(`از ${item.sourceUnit.name}`);
  else if (item.targetUnit?.name && item.kind === 'internal') parties.push(`به ${item.targetUnit.name}`);

  const due = item.dueDate || '';
  const overdue = due && due < tehranDateKey() && !['archived', 'canceled'].includes(item.status);

  return (
    <div className="letters-item">
      <div className="letters-item__top">
        <div className="letters-item__titles">
          <Link href={`/dashboard/admin/letters/${item.id}`} className="letters-item__subject">
            {item.subject || 'بدون موضوع'}
          </Link>
          <div className="letters-item__tags">
            <span className="tag tag--dark">{KIND_LABEL[item.kind] || item.kind}</span>
            <span className="tag tag--wine">{DOC_TYPE_LABEL[item.docType] || item.docType}</span>
            <span className={statTone(STATUS_TONE[item.status])}>{STATUS_LABEL[item.status] || item.status}</span>
            {item.priority && item.priority !== 'normal' ? (
              <span className="letters-tag letters-tag--red">{PRIORITY_LABEL[item.priority] || item.priority}</span>
            ) : null}
            {item.confidentiality && item.confidentiality !== 'normal' ? (
              <span className="letters-tag letters-tag--gold">{CONFIDENTIALITY_LABEL[item.confidentiality]}</span>
            ) : null}
          </div>
        </div>
        <div className="letters-item__nums">
          {item.registerNo ? <span title="شماره ثبت">ثبت {faDigits(item.registerNo)}</span> : null}
          {item.indicatorNo ? <span title="شماره اندیکاتور">{faDigits(item.indicatorNo)}</span> : null}
          {item.publicCode ? <span title="کد رهگیری">کد {item.publicCode}</span> : null}
        </div>
      </div>

      <div className="letters-item__meta">
        {item.letterDate ? <span><Icon name="calendar" size={14} /> {formatShamsi(item.letterDate)}</span> : null}
        {due ? <span className={overdue ? 'letters-item__due letters-item__due--over' : 'letters-item__due'}><Icon name="clock" size={14} /> مهلت: {formatShamsi(due)}</span> : null}
        {item.createdByName ? <span><Icon name="user" size={14} /> {item.createdByName}</span> : null}
        {parties.slice(0, 2).map((p, i) => (
          <span key={i} className="letters-item__party">{p}</span>
        ))}
      </div>

      {counts.length ? (
        <div className="letters-item__counts">
          {counts.map((x, i) => (
            <span key={i}><Icon name={x.icon} size={13} /> {x.label}</span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function LettersList({ initialTab = 'all', initialKind = '', initialStatus = '' }) {
  const [tab, setTab] = useState(TABS.some((t) => t.key === initialTab) ? initialTab : 'all');
  const [q, setQ] = useState('');
  const [qInput, setQInput] = useState('');
  const [status, setStatus] = useState(STATUSES.some((s) => s.key === initialStatus) ? initialStatus : '');
  const [kind, setKind] = useState(LETTER_KINDS.some((k) => k.key === initialKind) ? initialKind : '');
  const [docType, setDocType] = useState('');
  const [priority, setPriority] = useState('');
  const [unitId, setUnitId] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    fetch('/api/admin/letters/units')
      .then((r) => r.json())
      .then((j) => { if (alive && j?.ok) setUnits(j.items || []); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    params.set('tab', tab);
    params.set('page', String(page));
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    if (kind) params.set('kind', kind);
    if (docType) params.set('docType', docType);
    if (priority) params.set('priority', priority);
    if (unitId) params.set('unitId', unitId);
    try {
      const res = await fetch(`/api/admin/letters?${params.toString()}`);
      const json = await res.json();
      if (!json?.ok) throw new Error(json?.error || 'خطا در دریافت فهرست نامه‌ها');
      setData(json);
    } catch (e) {
      setError(e?.message || 'خطا در دریافت فهرست نامه‌ها');
    } finally {
      setLoading(false);
    }
  }, [tab, page, q, status, kind, docType, priority, unitId]);

  useEffect(() => { load(); }, [load]);

  const stats = data?.stats || {};
  const items = data?.items || [];
  const total = data?.total || 0;
  const pageSize = data?.pageSize || 20;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  const setTabAndReset = (next) => { setTab(next); setPage(1); };

  const applySearch = (e) => {
    e.preventDefault();
    setQ(qInput.trim());
    setPage(1);
  };

  const clearFilters = () => {
    setQ('');
    setQInput('');
    setStatus('');
    setKind('');
    setDocType('');
    setPriority('');
    setUnitId('');
    setPage(1);
  };

  const hasFilters = !!(q || status || kind || docType || priority || unitId);
  const tabCount = useMemo(() => (data?.stats?.total ?? 0), [data]);

  return (
    <div className="letters-wrap">
      <div className="letters-toolbar">
        <div className="letters-toolbar__actions">
          <Link href="/dashboard/admin/letters/new" className="btn btn--gold btn--sm">
            <Icon name="plus" size={16} /> نامهٔ جدید
          </Link>
          <Link href="/dashboard/admin/letters/reports" className="btn btn--outline btn--sm">
            <Icon name="chart" size={16} /> گزارش‌ها
          </Link>
          <Link href="/dashboard/admin/letters/settings" className="btn btn--outline btn--sm">
            <Icon name="settings" size={16} /> تنظیمات نامه‌نگاری
          </Link>
        </div>
      </div>

      <div className="letters-stats">
        <StatCard label="کل نامه‌ها" value={stats.total ?? tabCount} active={tab === 'all'} onClick={() => setTabAndReset('all')} />
        <StatCard label="وارده" value={stats.incoming} tone="blue" active={tab === 'incoming'} onClick={() => setTabAndReset('incoming')} />
        <StatCard label="صادره" value={stats.outgoing} tone="green" active={tab === 'outgoing'} onClick={() => setTabAndReset('outgoing')} />
        <StatCard label="داخلی" value={stats.internal} tone="gold" active={tab === 'internal'} onClick={() => setTabAndReset('internal')} />
        <StatCard label="پیش‌نویس" value={stats.drafts} active={tab === 'drafts'} onClick={() => setTabAndReset('drafts')} />
        <StatCard label="در جریان" value={stats.inProgress} tone="gold" onClick={() => { clearFilters(); setStatus('in_progress'); setTab('all'); setPage(1); }} />
        <StatCard label="در انتظار امضا" value={stats.pendingSignature} tone="gold" onClick={() => { clearFilters(); setStatus('pending_signature'); setTab('all'); setPage(1); }} />
        <StatCard label="در انتظار من" value={stats.myPending} tone="red" active={tab === 'pending'} onClick={() => setTabAndReset('pending')} />
        <StatCard label="ارجاع به من" value={stats.openReferrals ?? stats.assigned ?? 0} active={tab === 'assigned'} onClick={() => setTabAndReset('assigned')} />
        <StatCard label="ارجاع سررسید گذشته" value={stats.overdueReferrals} tone="red" />
        <StatCard label="ارجاع نزدیک مهلت" value={stats.dueSoonReferrals} tone="gold" />
        <StatCard label="بایگانی" value={stats.archived} tone="dark" active={tab === 'archive'} onClick={() => setTabAndReset('archive')} />
      </div>

      <div className="letters-tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`fc-pill${tab === t.key ? ' is-active' : ''}`}
            onClick={() => setTabAndReset(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <form className="letters-filters" onSubmit={applySearch}>
        <input
          className="form-input letters-filters__search"
          type="search"
          placeholder="جستجو در موضوع، شماره ثبت، اندیکاتور، متن، فرستنده، گیرنده..."
          value={qInput}
          onChange={(e) => setQInput(e.target.value)}
        />
        <select className="form-input" value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}>
          <option value="">همهٔ انواع</option>
          {LETTER_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
        </select>
        <select className="form-input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">همهٔ وضعیت‌ها</option>
          {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <select className="form-input" value={docType} onChange={(e) => { setDocType(e.target.value); setPage(1); }}>
          <option value="">همهٔ قالب‌ها</option>
          {DOC_TYPES.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
        </select>
        <select className="form-input" value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }}>
          <option value="">همهٔ اولویت‌ها</option>
          {PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        </select>
        <select className="form-input" value={unitId} onChange={(e) => { setUnitId(e.target.value); setPage(1); }}>
          <option value="">همهٔ واحدها</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <button type="submit" className="btn btn--dark btn--sm">جستجو</button>
        {hasFilters ? (
          <button type="button" className="btn btn--outline btn--sm" onClick={clearFilters}>حذف فیلترها</button>
        ) : null}
      </form>

      {error ? <p className="form-error">{error}</p> : null}

      {loading && !data ? (
        <p className="fc-loading">در حال بارگذاری نامه‌ها…</p>
      ) : items.length === 0 ? (
        <div className="fc-empty">
          <p>نامه‌ای با این شرایط پیدا نشد.</p>
          <Link href="/dashboard/admin/letters/new" className="btn btn--gold btn--sm">ثبت اولین نامه</Link>
        </div>
      ) : (
        <div className="letters-list">
          {items.map((item) => <LetterRow key={item.id} item={item} />)}
        </div>
      )}

      {total > pageSize ? (
        <div className="calls-pager letters-pager">
          <button type="button" className="btn btn--outline btn--sm" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            قبلی
          </button>
          <span className="letters-pager__info">
            صفحهٔ {faDigits(page)} از {faDigits(pageCount)} — {faDigits(total)} نامه
          </span>
          <button type="button" className="btn btn--outline btn--sm" disabled={page >= pageCount || loading} onClick={() => setPage((p) => Math.min(pageCount, p + 1))}>
            بعدی
          </button>
        </div>
      ) : null}
    </div>
  );
}
