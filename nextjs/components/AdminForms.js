'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import { shareOrigin } from '@/lib/shareOrigin';

const STATUS_LABEL = { draft: 'پیش‌نویس', published: 'منتشرشده', closed: 'بسته' };
const dateFmt = new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });

// فهرست فرم‌ها: ساخت، کپی لینک عمومی و ورود به ویرایشگر.
export default function AdminForms({ initialForms = [] }) {
  const [forms, setForms] = useState(initialForms);
  const [loading, setLoading] = useState(initialForms.length === 0);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState('');
  const [origin, setOrigin] = useState('');

  useEffect(() => { setOrigin(shareOrigin()); }, []);

  async function load() {
    setLoading(true);
    const res = await fetch('/api/admin/forms');
    const data = await res.json().catch(() => ({}));
    if (data.ok) { setForms(data.forms); setError(''); }
    else setError(data.error || 'بارگذاری فرم‌ها انجام نشد.');
    setLoading(false);
  }

  // فهرست از سرور آمده؛ فقط اگر خالی بود یک بار از API تازه می‌کنیم.
  useEffect(() => { if (initialForms.length === 0) load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function create(e) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setError('');
    const res = await fetch('/api/admin/forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    });
    const data = await res.json().catch(() => ({}));
    setCreating(false);
    if (!data.ok) { setError(data.error || 'ساخت فرم انجام نشد.'); return; }
    window.location.href = `/dashboard/admin/forms/${data.form.id}`;
  }

  async function remove(form) {
    if (!window.confirm(`فرم «${form.title}» و ${form.responses} پاسخ آن حذف شود؟ این کار برگشت‌پذیر نیست.`)) return;
    const res = await fetch(`/api/admin/forms/${form.id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (data.ok) setForms((list) => list.filter((f) => f.id !== form.id));
    else setError(data.error || 'حذف انجام نشد.');
  }

  async function copyLink(form) {
    const url = `${origin}/f/${form.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(form.id);
      window.setTimeout(() => setCopied(''), 2000);
    } catch {
      window.prompt('این لینک را کپی کنید:', url);
    }
  }

  return (
    <div className="fb">
      <form className="fb-create" onSubmit={create}>
        <label className="fb-create__field">
          <span>عنوان فرم تازه</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="مثلاً ثبت‌نام کارگاه خوشنویسی" required />
        </label>
        <button type="submit" className="fb-btn fb-btn--solid" disabled={creating}>
          {creating ? 'در حال ساخت…' : 'ساخت فرم'}
        </button>
      </form>

      {error ? <p className="fb-alert" role="alert">{error}</p> : null}

      {loading ? (
        <p className="fb-empty">در حال دریافت فرم‌ها…</p>
      ) : forms.length === 0 ? (
        <p className="fb-empty">هنوز فرمی نساخته‌اید. با عنوان بالا اولین فرم را بسازید.</p>
      ) : (
        <div className="fb-list">
          {forms.map((form) => (
            <article className="fb-item" key={form.id}>
              <div className="fb-item__main">
                <Link href={`/dashboard/admin/forms/${form.id}`} className="fb-item__title">{form.title}</Link>
                <div className="fb-item__meta">
                  <span className={`fb-badge fb-badge--${form.status}`}>{STATUS_LABEL[form.status] || form.status}</span>
                  <span>{form.responses.toLocaleString('fa-IR')} پاسخ</span>
                  <span className="fb-item__views">
                    {Number(form.views || 0).toLocaleString('fa-IR')} بازدید
                    {Number(form.visitors || 0) > 0 ? ` · ${Number(form.visitors).toLocaleString('fa-IR')} نفر` : ''}
                    {Number(form.viewsToday || 0) > 0 ? ` · امروز ${Number(form.viewsToday).toLocaleString('fa-IR')}` : ''}
                  </span>
                  <span>{dateFmt.format(new Date(form.updatedAt))}</span>
                  <span dir="ltr" className="fb-item__slug">/f/{form.slug}</span>
                </div>
              </div>
              <div className="fb-item__actions">
                <Link href={`/dashboard/admin/forms/${form.id}/responses`} className="fb-btn fb-btn--solid">
                  پاسخ‌ها {form.responses ? `(${form.responses.toLocaleString('fa-IR')})` : ''}
                </Link>
                <Link href={`/dashboard/admin/forms/${form.id}`} className="fb-btn fb-btn--ghost">ویرایش</Link>
                <button type="button" className="fb-btn fb-btn--ghost" onClick={() => copyLink(form)}>
                  {copied === form.id ? 'کپی شد' : 'کپی لینک'}
                </button>
                {form.status === 'published' ? (
                  <a href={`/f/${form.slug}`} target="_blank" rel="noopener noreferrer" className="fb-btn fb-btn--ghost">دیدن فرم</a>
                ) : null}
                <button type="button" className="fb-btn fb-btn--danger" onClick={() => remove(form)} aria-label={`حذف ${form.title}`}>
                  <Icon name="trash" size={15} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
