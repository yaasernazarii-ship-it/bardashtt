'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

const STATUS_LABEL = { draft: 'پیش‌نویس', published: 'منتشرشده', paused: 'متوقف', archived: 'بایگانی' };
const fa = (n) => String(n ?? 0).toLocaleString('fa-IR');

export default function AdminPlayGames() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/play/games', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'خطا در خواندن بازی‌ها'); return; }
      setGames(data.games || []);
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function act(id, action) {
    setBusy(id);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/play/games/${id}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError((data.errors && data.errors.length ? `${data.error} ${data.errors.slice(0, 3).join(' ')}` : data.error) || 'عملیات انجام نشد.');
        return;
      }
      setNotice(action === 'publish' ? `نسخهٔ ${fa(data.version)} منتشر شد.` : 'انجام شد.');
      await load();
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setBusy('');
    }
  }

  async function create() {
    setBusy('new');
    setError('');
    try {
      const res = await fetch('/api/admin/play/games', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ slug, title }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'ساخت بازی ممکن نشد.'); return; }
      setShowCreate(false); setSlug(''); setTitle('');
      setNotice('بازی ساخته شد. حالا محتوایش را ویرایش کن و منتشر کن.');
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

      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <button type="button" className="btn btn--dark btn--sm" onClick={() => setShowCreate((v) => !v)}>
          بازی تازه
        </button>
        <button type="button" className="btn btn--outline btn--sm" onClick={load}>تازه‌سازی</button>
      </div>

      {showCreate ? (
        <div className="dash-stat" style={{ display: 'grid', gap: 10, marginBottom: 18 }}>
          <label style={{ fontSize: '.82rem', color: 'var(--muted)' }}>
            نشانی لاتین (slug)
            <input className="pl-input" style={{ marginTop: 6, color: '#111', background: '#fff' }} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="acting-2" />
          </label>
          <label style={{ fontSize: '.82rem', color: 'var(--muted)' }}>
            عنوان
            <input className="pl-input" style={{ marginTop: 6, color: '#111', background: '#fff' }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="بازی تازه" />
          </label>
          <div>
            <button type="button" className="btn btn--gold btn--sm" disabled={busy === 'new'} onClick={create}>ساخت</button>
          </div>
        </div>
      ) : null}

      {loading ? <p style={{ color: 'var(--muted)' }}>در حال خواندن…</p> : null}

      <div style={{ display: 'grid', gap: 12 }}>
        {games.map((g) => (
          <div className="dash-stat" key={g.id} style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <div>
                <p style={{ margin: 0, fontWeight: 700 }}>{g.title}</p>
                <p style={{ margin: '4px 0 0', fontSize: '.8rem', color: 'var(--muted)' }}>
                  /{g.slug} · {STATUS_LABEL[g.status] || g.status} · {fa(g.versions?.count || 0)} نسخه
                  {' · '}{fa(g.attempts?.completed || 0)} تکمیل · {fa(g.attempts?.partial || 0)} نیمه‌کاره
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Link href={`/dashboard/admin/play/games/${g.id}`} className="btn btn--outline btn--sm">ویرایش</Link>
                <Link href={`/play/${g.slug}`} className="btn btn--ghost btn--sm" target="_blank">صفحهٔ عمومی</Link>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--gold btn--sm" disabled={busy === g.id} onClick={() => act(g.id, 'publish')}>
                انتشار پیش‌نویس
              </button>
              {g.status === 'published' ? (
                <button type="button" className="btn btn--outline btn--sm" disabled={busy === g.id} onClick={() => act(g.id, 'pause')}>توقف</button>
              ) : g.status === 'paused' ? (
                <button type="button" className="btn btn--outline btn--sm" disabled={busy === g.id} onClick={() => act(g.id, 'activate')}>فعال‌سازی</button>
              ) : null}
              {g.status !== 'archived' ? (
                <button type="button" className="btn btn--ghost btn--sm" disabled={busy === g.id} onClick={() => act(g.id, 'archive')}>بایگانی</button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
