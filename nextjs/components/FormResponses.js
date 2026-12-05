'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './Icon';

const dateFmt = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
});

// وضعیت پرداخت هر ثبت‌نام؛ فرم‌های رایگان ستون پرداخت ندارند.
const PAY_LABEL = {
  pending: 'در انتظار پرداخت',
  paid: 'پرداخت شد',
  canceled: 'لغو شد',
  failed: 'ناموفق',
};

// جدول پاسخ‌ها. خودِ داده از سرور رندر شده می‌آید؛ این کامپوننت فقط برای
// دکمه‌های حذف و «همه خوانده شد» است و بعد از هر تغییر صفحه را تازه می‌کند.
export default function FormResponses({ formId, fields, responses }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const unread = responses.filter((r) => !r.isRead).length;
  const hasPayment = responses.some((r) => r.paymentStatus && r.paymentStatus !== 'none');

  async function markAllRead() {
    setError('');
    const res = await fetch(`/api/admin/forms/${formId}/responses`, { method: 'PATCH' });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) { setError(data.error || 'انجام نشد.'); return; }
    startTransition(() => router.refresh());
  }

  async function remove(id) {
    if (!window.confirm('این پاسخ حذف شود؟ این کار برگشت‌پذیر نیست.')) return;
    setError('');
    setBusyId(id);
    const res = await fetch(`/api/admin/forms/${formId}/responses?responseId=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    setBusyId('');
    if (!data.ok) { setError(data.error || 'حذف انجام نشد.'); return; }
    startTransition(() => router.refresh());
  }

  if (responses.length === 0) {
    return <p className="fb-empty">هنوز پاسخی برای این فرم ثبت نشده است.</p>;
  }

  return (
    <div className="fb" style={{ opacity: pending ? 0.6 : 1 }}>
      <div className="fb-card">
        <div className="fb-card__head">
          <h2 className="fb-card__title">
            {responses.length.toLocaleString('fa-IR')} پاسخ
            {unread ? <span className="fb-tabs__badge" style={{ marginInlineStart: 8 }}>{unread.toLocaleString('fa-IR')} تازه</span> : null}
          </h2>
          <div className="fb-card__tools">
            {unread ? (
              <button type="button" className="fb-btn fb-btn--ghost" onClick={markAllRead} disabled={pending}>همه خوانده شد</button>
            ) : null}
          </div>
        </div>

        {error ? <p className="fb-alert" role="alert">{error}</p> : null}

        <div className="fb-tablewrap">
          <table className="fb-table">
            <thead>
              <tr>
                <th>تاریخ</th>
                {fields.map((f) => <th key={f.id}>{f.label}</th>)}
                {hasPayment ? <th>پرداخت</th> : null}
                <th aria-label="عملیات" />
              </tr>
            </thead>
            <tbody>
              {responses.map((r) => (
                <tr key={r.id} className={r.isRead ? '' : 'is-unread'}>
                  <td className="fb-table__date">{dateFmt.format(new Date(r.createdAt))}</td>
                  {fields.map((f) => {
                    const value = r.data[f.id];
                    const text = Array.isArray(value) ? value.join('، ') : value === undefined || value === '' ? '—' : String(value);
                    if (f.type === 'image' && text !== '—') {
                      return (
                        <td key={f.id}>
                          <a href={text} target="_blank" rel="noopener noreferrer" className="fb-img-link">مشاهدهٔ عکس</a>
                        </td>
                      );
                    }
                    return <td key={f.id} title={text}>{text}</td>;
                  })}
                  {hasPayment ? (
                    <td>
                      {r.paymentStatus && r.paymentStatus !== 'none' ? (
                        <span className={`fb-pay fb-pay--${r.paymentStatus}`}>
                          {PAY_LABEL[r.paymentStatus] || r.paymentStatus}
                          {r.paymentAmount ? ` · ${Number(r.paymentAmount).toLocaleString('fa-IR')}` : ''}
                        </span>
                      ) : '—'}
                    </td>
                  ) : null}
                  <td>
                    <button
                      type="button"
                      className="fb-btn fb-btn--danger"
                      onClick={() => remove(r.id)}
                      disabled={busyId === r.id}
                      aria-label="حذف پاسخ"
                    >
                      <Icon name="trash" size={14} />
                    </button>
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
