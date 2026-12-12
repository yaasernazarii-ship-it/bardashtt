'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

// ارسال دعوت پیامکی به هنرجویانی که حساب دارند ولی رزومه نساخته‌اند.
// پیش از ارسال، تعداد گیرندگان و متن نمونه نشان داده می‌شود تا مدیر بداند چه چیزی و برای چند نفر می‌رود.
export default function AdminResumeInvite() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  async function load() {
    setLoading(true);
    setError('');
    const response = await fetch('/api/admin/resume-invite-sms', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) setError(data.error || 'دریافت آمار ناموفق بود.');
    else setStats(data);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function send() {
    const count = stats?.pending ?? 0;
    if (!count) return;
    if (!window.confirm(`پیامک دعوت برای ${count.toLocaleString('fa-IR')} هنرجو ارسال شود؟ این کار برای هر نفر یک‌بار انجام می‌شود.`)) return;
    setBusy(true);
    setError('');
    setResult(null);
    const response = await fetch('/api/admin/resume-invite-sms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ limit: 200 }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(data.error || 'ارسال ناموفق بود.');
      return;
    }
    setResult(data);
    load();
  }

  if (loading) return <p>در حال بارگذاری…</p>;

  return (
    <div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      <div className="dash-stats" style={{ marginBottom: 16 }}>
        <div className="dash-stat">
          <div className="dash-stat__head"><span className="dash-stat__label">هنرجوی فعال</span></div>
          <div className="dash-stat__value">{(stats?.students ?? 0).toLocaleString('fa-IR')}</div>
        </div>
        <div className="dash-stat">
          <div className="dash-stat__head"><span className="dash-stat__label">رزومه ساخته‌اند</span></div>
          <div className="dash-stat__value">{(stats?.withResume ?? 0).toLocaleString('fa-IR')}</div>
        </div>
        <div className="dash-stat">
          <div className="dash-stat__head"><span className="dash-stat__label">قبلاً دعوت شده‌اند</span></div>
          <div className="dash-stat__value">{(stats?.invited ?? 0).toLocaleString('fa-IR')}</div>
        </div>
        <div className="dash-stat">
          <div className="dash-stat__head"><span className="dash-stat__label">در انتظار ارسال</span></div>
          <div className="dash-stat__value">{(stats?.pending ?? 0).toLocaleString('fa-IR')}</div>
        </div>
      </div>

      <div className="form-shell" style={{ marginBottom: 14 }}>
        <h2 className="heading" style={{ fontSize: '1.05rem', marginTop: 0 }}>متن پیامک</h2>
        <p style={{ whiteSpace: 'pre-line', lineHeight: 2, margin: '0 0 10px' }}>{stats?.preview || '—'}</p>
        <p className="fb-help">
          این متن را می‌توانید در{' '}
          <Link href="/dashboard/admin/content#resumeInviteSms">«متن‌های سایت» ← «پیامک دعوت به ساخت رزومه»</Link>{' '}
          عوض کنید. لینک داخل پیامک: <span dir="ltr">{stats?.link}</span>
        </p>

        {stats?.invalidPhone ? (
          <p className="fb-alert" role="alert">
            {stats.invalidPhone.toLocaleString('fa-IR')} حساب شمارهٔ موبایل معتبر ندارند و پیامک نمی‌گیرند؛
            شمارهٔ آن‌ها را از بخش کاربران اصلاح کنید.
          </p>
        ) : null}

        {!stats?.enabled ? (
          <p className="fb-alert" role="alert">ارسال دعوت در «متن‌های سایت» خاموش است.</p>
        ) : null}

        <button
          type="button"
          className="btn btn--primary"
          disabled={busy || !stats?.pending || !stats?.enabled}
          onClick={send}
        >
          {busy ? 'در حال ارسال…' : `ارسال پیامک به ${(stats?.pending ?? 0).toLocaleString('fa-IR')} نفر`}
        </button>

        {result ? (
          <p style={{ marginTop: 12 }}>
            ارسال شد: <strong>{result.sent.toLocaleString('fa-IR')}</strong> ·
            ناموفق: <strong>{result.failed.toLocaleString('fa-IR')}</strong> ·
            ردشده: <strong>{result.skipped.toLocaleString('fa-IR')}</strong> ·
            باقی‌مانده: <strong>{result.remaining.toLocaleString('fa-IR')}</strong>
          </p>
        ) : null}
      </div>

      {stats?.sample?.length ? (
        <div className="form-shell">
          <h2 className="heading" style={{ fontSize: '1.05rem', marginTop: 0 }}>چند نفر از گیرندگان</h2>
          <ul style={{ margin: 0, paddingInlineStart: 20, lineHeight: 2 }}>
            {stats.sample.map((person, i) => (
              <li key={i}>{person.name} <span dir="ltr" style={{ color: 'var(--muted)' }}>{person.phone}</span></li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
