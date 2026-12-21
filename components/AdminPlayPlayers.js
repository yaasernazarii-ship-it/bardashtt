'use client';

import { useCallback, useEffect, useState } from 'react';

const fa = (n) => String(n ?? 0).toLocaleString('fa-IR');
const STATUS = { active: 'در حال بازی', completed: 'تکمیل‌شده', partial: 'نیمه‌کاره', abandoned: 'رها‌شده', flagged: 'پرچم‌خورده' };
const BAND = { viewer: 'تماشاگر صحنه', seeker: 'کشف‌گر', maker: 'صحنه‌ساز', lead: 'صحنه‌گردان' };

export default function AdminPlayPlayers() {
  const [data, setData] = useState({ counts: {}, attempts: [] });
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/play/players${status ? `?status=${status}` : ''}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) { setError(json.error || 'خطا'); return; }
      setData(json);
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      {error ? <p style={{ color: '#b42318', fontSize: '.86rem' }}>{error}</p> : null}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {[['', 'همه'], ...Object.entries(STATUS)].map(([key, label]) => (
          <button key={key || 'all'} type="button" className={`btn btn--sm ${status === key ? 'btn--dark' : 'btn--outline'}`} onClick={() => setStatus(key)}>
            {label}{key && data.counts?.[key] != null ? ` (${fa(data.counts[key])})` : ''}
          </button>
        ))}
      </div>

      {loading ? <p style={{ color: 'var(--muted)' }}>در حال خواندن…</p> : null}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.82rem' }}>
          <thead>
            <tr style={{ textAlign: 'start', color: 'var(--muted)' }}>
              <th style={{ padding: '8px 6px' }}>تاریخ</th>
              <th style={{ padding: '8px 6px' }}>بازی</th>
              <th style={{ padding: '8px 6px' }}>وضعیت</th>
              <th style={{ padding: '8px 6px' }}>شاخص</th>
              <th style={{ padding: '8px 6px' }}>برچسب</th>
              <th style={{ padding: '8px 6px' }}>پاسخ</th>
              <th style={{ padding: '8px 6px' }}>سکوت</th>
              <th style={{ padding: '8px 6px' }}>بی‌پاسخ</th>
              <th style={{ padding: '8px 6px' }}>مدت</th>
            </tr>
          </thead>
          <tbody>
            {data.attempts.map((a) => (
              <tr key={a.id} style={{ borderTop: '1px solid rgba(27,27,27,.08)' }}>
                <td style={{ padding: '8px 6px' }}>{new Date(a.startedAt).toLocaleDateString('fa-IR')}</td>
                <td style={{ padding: '8px 6px' }}>{a.game}</td>
                <td style={{ padding: '8px 6px' }}>{STATUS[a.status] || a.status}</td>
                <td style={{ padding: '8px 6px', fontWeight: 700 }}>{a.score != null ? fa(a.score) : '—'}</td>
                <td style={{ padding: '8px 6px' }}>{a.band ? BAND[a.band] || a.band : '—'}</td>
                <td style={{ padding: '8px 6px' }}>{fa(a.answersCount)}</td>
                <td style={{ padding: '8px 6px' }}>{fa(a.silenceCount)}</td>
                <td style={{ padding: '8px 6px' }}>{fa(a.unansweredCount)}</td>
                <td style={{ padding: '8px 6px' }}>{a.totalMs ? `${fa(Math.round(a.totalMs / 60000))} دقیقه` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!loading && !data.attempts.length ? <p style={{ color: 'var(--muted)', fontSize: '.86rem' }}>هنوز اجرایی ثبت نشده است.</p> : null}
    </div>
  );
}
