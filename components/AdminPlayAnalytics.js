'use client';

import { useEffect, useState } from 'react';

const fa = (n) => String(n ?? 0).toLocaleString('fa-IR');
const BAND = { viewer: 'تماشاگر صحنه', seeker: 'کشف‌گر', maker: 'صحنه‌ساز', lead: 'صحنه‌گردان', none: 'بدون شاخص' };

export default function AdminPlayAnalytics() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    fetch('/api/admin/play/analytics', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (!alive) return; if (d.ok) setData(d); else setError(d.error || 'خطا'); })
      .catch(() => { if (alive) setError('اتصال برقرار نشد.'); });
    return () => { alive = false; };
  }, []);

  if (error) return <p style={{ color: '#b42318', fontSize: '.86rem' }}>{error}</p>;
  if (!data) return <p style={{ color: 'var(--muted)' }}>در حال خواندن…</p>;

  const t = data.totals;
  const maxReached = Math.max(1, ...data.beats.map((b) => b.reached));

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      <div className="dash-stats">
        {[
          ['شروع‌ها', t.started],
          ['تکمیل', t.completed],
          ['نرخ تکمیل', `${fa(t.completionRate)}٪`],
          ['سرنخ', t.leads],
          ['مشاوره', t.consults],
          ['نرخ تبدیل', `${fa(t.leadRate)}٪`],
        ].map(([label, value]) => (
          <div className="dash-stat" key={label}>
            <p className="dash-stat__label">{label}</p>
            <p style={{ fontSize: '1.5rem', fontWeight: 800, margin: '8px 0 0' }}>{typeof value === 'number' ? fa(value) : value}</p>
          </div>
        ))}
      </div>

      <div>
        <h2 style={{ fontSize: '1rem', margin: '0 0 10px' }}>توزیع برچسب</h2>
        <div style={{ display: 'grid', gap: 8 }}>
          {Object.entries(data.bands).map(([key, count]) => {
            const pct = t.started ? Math.round((count / t.started) * 100) : 0;
            return (
              <div key={key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.82rem', marginBottom: 4 }}>
                  <span>{BAND[key] || key}</span>
                  <span>{fa(count)} — {fa(pct)}٪</span>
                </div>
                <div style={{ height: 6, background: 'rgba(27,27,27,.08)', borderRadius: 3 }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: '#C9A227', borderRadius: 3 }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h2 style={{ fontSize: '1rem', margin: '0 0 10px' }}>ریزش هر لحظه</h2>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.8rem' }}>
            <thead>
              <tr style={{ color: 'var(--muted)' }}>
                <th style={{ padding: '6px', textAlign: 'start' }}>#</th>
                <th style={{ padding: '6px', textAlign: 'start' }}>صحنه</th>
                <th style={{ padding: '6px', textAlign: 'start' }}>رسیده</th>
                <th style={{ padding: '6px', textAlign: 'start' }}>پاسخ</th>
                <th style={{ padding: '6px', textAlign: 'start' }}>بی‌پاسخ</th>
                <th style={{ padding: '6px', width: '35%' }}>نمودار</th>
              </tr>
            </thead>
            <tbody>
              {data.beats.map((b) => (
                <tr key={b.beat} style={{ borderTop: '1px solid rgba(27,27,27,.08)' }}>
                  <td style={{ padding: '6px' }}>{fa(b.index)}</td>
                  <td style={{ padding: '6px' }}>{b.scenario}</td>
                  <td style={{ padding: '6px' }}>{fa(b.reached)}</td>
                  <td style={{ padding: '6px' }}>{fa(b.answered)}</td>
                  <td style={{ padding: '6px' }}>{fa(b.skipped)}</td>
                  <td style={{ padding: '6px' }}>
                    <div style={{ height: 6, background: 'rgba(27,27,27,.08)', borderRadius: 3 }}>
                      <div style={{ width: `${Math.round((b.reached / maxReached) * 100)}%`, height: '100%', background: '#1b1b1b', borderRadius: 3 }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
