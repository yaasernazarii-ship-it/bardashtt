'use client';

import { useEffect, useMemo, useState } from 'react';

const ROLE_LABEL = {
  admin: 'مدیر', editor: 'ادیتور', staff: 'همکار', student: 'هنرجو',
  filmmaker: 'فیلم‌ساز', member: 'کاربر',
};

function faDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('fa-IR', {
    year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

// توضیح کوتاه دستگاه از رشتهٔ User-Agent تا مدیر مجبور نشود متن طولانی خام را بخواند.
function deviceLabel(ua) {
  const s = String(ua || '');
  if (!s) return 'دستگاه نامشخص';
  const device = /iPhone/.test(s) ? 'آیفون'
    : /iPad/.test(s) ? 'آی‌پد'
      : /Android/.test(s) ? 'اندروید'
        : /Windows/.test(s) ? 'ویندوز'
          : /Macintosh|Mac OS X/.test(s) ? 'مک'
            : /Linux/.test(s) ? 'لینوکس'
              : 'دستگاه دیگر';
  const browser = /Edg\//.test(s) ? 'Edge'
    : /Chrome\//.test(s) && !/Chromium/.test(s) ? 'کروم'
      : /Firefox\//.test(s) ? 'فایرفاکس'
        : /Safari\//.test(s) && !/Chrome/.test(s) ? 'سافاری'
          : null;
  return browser ? `${device} · ${browser}` : device;
}

export default function AdminAccountSessions() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [query, setQuery] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    const response = await fetch('/api/admin/account-sessions', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) setError(data.error || 'دریافت نشست‌ها ناموفق بود.');
    else setSessions(data.sessions || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function revoke(session) {
    const name = session.user.displayName || session.user.username || session.user.phone;
    const isSelf = session.current;
    const message = isSelf
      ? 'این نشست مال خودِ همین دستگاه است. با ابطال آن از حساب خارج می‌شوید. ادامه می‌دهید؟'
      : `نشست فعال «${name}» باطل شود؟ این دستگاه از حساب خارج می‌شود.`;
    if (!window.confirm(message)) return;
    setBusy(session.id);
    setError('');
    const response = await fetch(`/api/admin/account-sessions/${encodeURIComponent(session.id)}`, { method: 'DELETE' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data.error || 'ابطال نشست ناموفق بود.');
      setBusy('');
      return;
    }
    setSessions((items) => items.filter((item) => item.id !== session.id));
    setBusy('');
    if (isSelf) window.location.assign('/auth');
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) => {
      const name = `${s.user.displayName || ''} ${s.user.username || ''} ${s.user.phone || ''}`.toLowerCase();
      return name.includes(q) || String(s.ipAddress || '').includes(q);
    });
  }, [sessions, query]);

  if (loading) return <div className="card">در حال دریافت نشست‌ها…</div>;

  const students = sessions.filter((s) => s.user.role === 'student').length;
  const team = sessions.length - students;

  return (
    <div className="card">
      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="session-summary">
        <span><strong>{sessions.length.toLocaleString('fa-IR')}</strong> نشست فعال</span>
        <span><strong>{team.toLocaleString('fa-IR')}</strong> مدیر/همکار</span>
        <span><strong>{students.toLocaleString('fa-IR')}</strong> هنرجو</span>
      </div>

      <input
        className="form-input"
        style={{ display: 'block', width: '100%', margin: '12px 0 14px' }}
        placeholder="جست‌وجوی نام، نام کاربری، موبایل یا IP…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {visible.length === 0 ? (
        <p>{sessions.length === 0 ? 'نشست فعالی وجود ندارد.' : 'نتیجه‌ای برای این جست‌وجو پیدا نشد.'}</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>کاربر</th><th>نقش</th><th>آخرین فعالیت</th><th>انقضا</th><th>دستگاه / IP</th><th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((session) => {
                const inactive = session.user.active === false;
                return (
                  <tr key={session.id}>
                    <td>
                      <span>{session.user.displayName || session.user.username || session.user.phone}</span>
                      {session.current ? <span className="session-tag session-tag--self">این نشست شما</span> : null}
                      {inactive ? <span className="session-tag session-tag--off">حساب غیرفعال</span> : null}
                    </td>
                    <td>{ROLE_LABEL[session.user.role] || session.user.role}</td>
                    <td>{faDate(session.lastSeenAt)}</td>
                    <td>{faDate(session.expiresAt)}</td>
                    <td dir="ltr" style={{ maxWidth: 300, overflowWrap: 'anywhere' }}>
                      {deviceLabel(session.userAgent)}<br />
                      <small style={{ color: 'var(--muted)' }}>{session.ipAddress || 'IP نامشخص'}</small>
                    </td>
                    <td>
                      <button
                        className="btn btn--danger btn--sm"
                        disabled={busy === session.id}
                        onClick={() => revoke(session)}
                      >
                        {busy === session.id ? 'در حال ابطال…' : 'ابطال نشست'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
