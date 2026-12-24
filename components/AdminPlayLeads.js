'use client';

import { useCallback, useEffect, useState } from 'react';

const fa = (n) => String(n ?? 0).toLocaleString('fa-IR');
const STATUS = { new: 'تازه', contacted: 'تماس گرفته شد', consult_requested: 'درخواست مشاوره', registered: 'تبدیل به درخواست', rejected: 'رد شده' };
const inputStyle = { padding: '8px 10px', border: '1px solid rgba(27,27,27,.16)', borderRadius: 6, font: 'inherit', fontSize: 14, background: '#fff', color: '#111' };

export default function AdminPlayLeads() {
  const [leads, setLeads] = useState([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (status) params.set('status', status);
      const res = await fetch(`/api/admin/play/leads?${params.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) { setError(json.error || 'خطا'); return; }
      setLeads(json.leads || []);
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setLoading(false);
    }
  }, [q, status]);

  useEffect(() => {
    const id = setTimeout(load, 250);
    return () => clearTimeout(id);
  }, [load]);

  async function patch(id, data) {
    setBusy(id); setError(''); setNotice('');
    try {
      const res = await fetch('/api/admin/play/leads', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, ...data }),
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error || 'ذخیره نشد.'); return; }
      setNotice('ذخیره شد.');
      await load();
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setBusy('');
    }
  }

  async function convert(id) {
    setBusy(id); setError(''); setNotice('');
    try {
      const res = await fetch('/api/admin/play/leads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error || 'تبدیل انجام نشد.'); return; }
      setNotice(json.existing ? 'از قبل درخواست عضویت باز دارد.' : 'درخواست عضویت ساخته شد.');
      await load();
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setBusy('');
    }
  }

  return (
    <div>
      {error ? <p style={{ color: '#b42318', fontSize: '.86rem' }}>{error}</p> : null}
      {notice ? <p style={{ color: '#3f6212', fontSize: '.86rem' }}>{notice}</p> : null}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16, alignItems: 'center' }}>
        <input style={{ ...inputStyle, minWidth: 200 }} placeholder="جست‌وجوی شماره یا نام" value={q} onChange={(e) => setQ(e.target.value)} />
        <select style={inputStyle} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">همهٔ وضعیت‌ها</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <a className="btn btn--outline btn--sm" href={`/api/admin/play/leads?format=csv${status ? `&status=${status}` : ''}`}>خروجی CSV</a>
      </div>

      {loading ? <p style={{ color: 'var(--muted)' }}>در حال خواندن…</p> : null}

      <div style={{ display: 'grid', gap: 10 }}>
        {leads.map((l) => (
          <div key={l.id} className="dash-stat" style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <div>
                <p style={{ margin: 0, fontWeight: 700 }}>{l.name || 'بی‌نام'} — {l.phone}</p>
                <p style={{ margin: '4px 0 0', fontSize: '.78rem', color: 'var(--muted)' }}>
                  {new Date(l.createdAt).toLocaleDateString('fa-IR')} · {l.gameSlug} · شاخص {l.score != null ? fa(l.score) : '—'}
                  {' · '}{l.consentReport ? 'گزارش ✓' : ''}{l.consentConsult ? ' مشاوره ✓' : ''}{l.consentMarketing ? ' تبلیغات ✓' : ''}
                </p>
              </div>
              <select style={inputStyle} value={l.status} onChange={(e) => patch(l.id, { status: e.target.value })} disabled={busy === l.id}>
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                placeholder="یادداشت"
                defaultValue={l.note || ''}
                onBlur={(e) => { if (e.target.value !== (l.note || '')) patch(l.id, { note: e.target.value }); }}
              />
              <button type="button" className="btn btn--dark btn--sm" disabled={busy === l.id} onClick={() => convert(l.id)}>
                تبدیل به درخواست عضویت
              </button>
            </div>
          </div>
        ))}
      </div>
      {!loading && !leads.length ? <p style={{ color: 'var(--muted)', fontSize: '.86rem' }}>سرنخی ثبت نشده است.</p> : null}
    </div>
  );
}
