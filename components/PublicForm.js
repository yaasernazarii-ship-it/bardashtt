'use client';

import { useMemo, useState } from 'react';
import Icon from './Icon';

// رندر فرم عمومی از تعریف فیلدها. اعتبارسنجی نهایی سمت سرور انجام می‌شود؛
// این‌جا فقط جلوی ارسال خالی/نامعتبر گرفته می‌شود تا کاربر رفت‌وبرگشت اضافه نکند.
export default function PublicForm({ slug, fields, submitText, successText, payment = null }) {
  const [values, setValues] = useState(() => {
    const init = {};
    for (const f of fields) init[f.id] = f.type === 'checkbox' ? [] : '';
    return init;
  });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sentMessage, setSentMessage] = useState('');
  // لینک صفحهٔ اقساط برای ثبت‌نام اقساطی؛ کاربر باید بتواند ذخیره یا کپی کند.
  const [installmentsUrl, setInstallmentsUrl] = useState('');
  // طرح اقساط فرم؛ پیش‌فرض انتخاب‌شده است تا همان چیزی که مدیر تنظیم کرده
  // روی فرم دیده شود. پرداخت‌کننده می‌تواند تیک را بردارد و کل مبلغ را یک‌جا بدهد.
  const plan = payment?.installments || null;
  const [installmentPay, setInstallmentPay] = useState(Boolean(payment?.installments));
  const payNow = plan && installmentPay ? plan.first : payment?.amount;
  const [error, setError] = useState('');
  const [redirecting, setRedirecting] = useState(false);
  // وضعیت آپلود عکس برای هر فیلد: uploading | error message
  const [uploading, setUploading] = useState({});
  const [uploadError, setUploadError] = useState({});

  // فیلدهای شماره‌ای همیشه با ارقام لاتین نمایش داده می‌شوند؛ اگر کاربر با صفحه‌کلید
  // فارسی تایپ کند، همان لحظه تبدیل می‌شود و ثبت هم انگلیسی انجام می‌گیرد.
  function latinDigits(value) {
    return String(value).replace(/[۰-۹٠-٩]/g, (ch) => {
      const code = ch.charCodeAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    });
  }

  function setValue(id, value) {
    const field = fields.find((f) => f.id === id);
    const next = field && (field.type === 'tel' || field.type === 'number') ? latinDigits(value) : value;
    setValues((v) => ({ ...v, [id]: next }));
    if (errors[id]) setErrors((e) => { const nextErrors = { ...e }; delete nextErrors[id]; return nextErrors; });
    if (error) setError('');
  }

  function toggleOption(id, option) {
    setValues((v) => {
      const list = Array.isArray(v[id]) ? v[id] : [];
      return { ...v, [id]: list.includes(option) ? list.filter((o) => o !== option) : [...list, option] };
    });
    if (errors[id]) setErrors((e) => { const nextErrors = { ...e }; delete nextErrors[id]; return nextErrors; });
  }

  // عکس همان لحظهٔ انتخاب آپلود می‌شود و نشانی‌اش در مقدار فیلد می‌نشیند؛
  // این‌طور هنگام ارسال فرم، فایل بزرگ دوباره فرستاده نمی‌شود.
  async function uploadImage(fieldId, file) {
    if (!file) return;
    setUploadError((e) => ({ ...e, [fieldId]: '' }));
    setUploading((u) => ({ ...u, [fieldId]: true }));
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`/api/forms/${slug}/upload`, { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!data.ok) {
        setUploadError((e) => ({ ...e, [fieldId]: data.error || 'بارگذاری عکس انجام نشد.' }));
        return;
      }
      setValues((v) => ({ ...v, [fieldId]: data.url }));
      if (errors[fieldId]) setErrors((e) => { const n = { ...e }; delete n[fieldId]; return n; });
    } catch {
      setUploadError((e) => ({ ...e, [fieldId]: 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.' }));
    } finally {
      setUploading((u) => ({ ...u, [fieldId]: false }));
    }
  }

  // خطاها را برمی‌گرداند تا فراخوان بتواند به همان فیلد اسکرول کند؛
  // setState ناهمگام است و خواندن errors بلافاصله بعد از آن مقدار قبلی را می‌دهد.
  function localCheck() {
    const found = {};
    for (const f of fields) {
      const value = values[f.id];
      if (!f.required) continue;
      if (f.type === 'checkbox' ? !Array.isArray(value) || value.length === 0 : !String(value ?? '').trim()) {
        found[f.id] = 'این بخش الزامی است.';
      }
    }
    setErrors(found);
    return found;
  }

  async function submit(e) {
    e.preventDefault();
    if (sending) return;
    if (Object.values(uploading).some(Boolean)) {
      setError('عکس در حال بارگذاری است؛ چند لحظه صبر کنید.');
      return;
    }
    const found = localCheck();
    if (Object.keys(found).length) {
      // کاربر را به اولین خطا می‌بریم تا در فرم بلند گم نشود.
      const firstId = fields.find((f) => found[f.id])?.id;
      if (firstId) document.getElementById(`pf-${firstId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSending(true);
    setError('');
    try {
      const res = await fetch(`/api/forms/${slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, ...(plan ? { installments: installmentPay } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!data.ok) {
        if (data.fields && typeof data.fields === 'object') setErrors(data.fields);
        setError(data.error || 'ارسال انجام نشد؛ دوباره تلاش کنید.');
        return;
      }
      // پاسخ ثبت شد و باید به درگاه برود؛ فرم را «ثبت‌شده» نشان نمی‌دهیم تا
      // کاربر فکر نکند پرداخت هم تمام شده است.
      if (data.redirectUrl) {
        setRedirecting(true);
        window.location.assign(data.redirectUrl);
        return;
      }
      setSentMessage(data.message || successText);
      setInstallmentsUrl(data.installmentsUrl || '');
      setSent(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError('ارتباط با سرور برقرار نشد؛ اتصال اینترنت را بررسی کنید.');
    } finally {
      setSending(false);
    }
  }

  // درصد پیشرفت بر اساس فیلدهای الزامی پر شده؛ فقط برای تشویق، نه مسدود کردن.
  const progress = useMemo(() => {
    const required = fields.filter((f) => f.required);
    if (!required.length) return null;
    const done = required.filter((f) => {
      const v = values[f.id];
      return f.type === 'checkbox' ? Array.isArray(v) && v.length > 0 : String(v ?? '').trim() !== '';
    }).length;
    return { done, total: required.length, percent: Math.round((done / required.length) * 100) };
  }, [fields, values]);

  if (sent) {
    return (
      <div className="pf-done" role="status">
        <span className="pf-done__ico" aria-hidden="true"><Icon name="checkMark" size={26} /></span>
        <h2 className="pf-done__title">ثبت شد</h2>
        <p>{sentMessage || successText}</p>
        {installmentsUrl ? (
          <div className="pf-done__link">
            <p>لینک اختصاصی اقساط شما (این را نگه دارید تا اقساط بعدی را از همین‌جا پرداخت کنید):</p>
            <a href={installmentsUrl} dir="ltr">{installmentsUrl}</a>
            <button
              type="button"
              className="pf-done__again"
              onClick={() => {
                navigator.clipboard?.writeText(installmentsUrl)
                  .then(() => setSentMessage('لینک اقساط کپی شد.'))
                  .catch(() => window.prompt('این لینک را کپی کنید:', installmentsUrl));
              }}
            >
              کپی لینک اقساط
            </button>
          </div>
        ) : null}
        <button type="button" className="pf-done__again" onClick={() => {
          const reset = {};
          for (const f of fields) reset[f.id] = f.type === 'checkbox' ? [] : '';
          setValues(reset);
          setErrors({});
          setUploadError({});
          setError('');
          setInstallmentsUrl('');
          setSent(false);
        }}>
          ارسال پاسخ دیگر
        </button>
      </div>
    );
  }

  return (
    <form className="pf-form" onSubmit={submit} noValidate>
      {progress ? (
        <div className="pf-progress" aria-hidden="true">
          <div className="pf-progress__bar">
            <span style={{ width: `${progress.percent}%` }} />
          </div>
          <small>{progress.done.toLocaleString('fa-IR')} از {progress.total.toLocaleString('fa-IR')} مورد الزامی</small>
        </div>
      ) : null}

      {fields.map((f, index) => {
        const id = `pf-${f.id}`;
        const describedBy = [f.help ? `${id}-help` : null, errors[f.id] ? `${id}-err` : null].filter(Boolean).join(' ') || undefined;
        return (
          <div className={`pf-field${errors[f.id] ? ' has-error' : ''}`} key={f.id}>
            <label className="pf-label" htmlFor={id}>
              <span className="pf-label__n" aria-hidden="true">{(index + 1).toLocaleString('fa-IR')}</span>
              <span className="pf-label__text">
                {f.label}
                {f.required ? <span className="pf-req" aria-hidden="true">*</span> : null}
              </span>
            </label>
            {f.help ? <p className="pf-help" id={`${id}-help`}>{f.help}</p> : null}

            {f.type === 'textarea' ? (
              <textarea
                id={id}
                rows={5}
                maxLength={5000}
                required={f.required}
                placeholder={f.placeholder || ''}
                aria-describedby={describedBy}
                value={values[f.id] || ''}
                onChange={(e) => setValue(f.id, e.target.value)}
              />
            ) : f.type === 'select' ? (
              <div className="pf-select">
                <select
                  id={id}
                  required={f.required}
                  aria-describedby={describedBy}
                  value={values[f.id] || ''}
                  onChange={(e) => setValue(f.id, e.target.value)}
                >
                  <option value="">انتخاب کنید…</option>
                  {(f.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
                <span className="pf-select__caret" aria-hidden="true" />
              </div>
            ) : f.type === 'radio' ? (
              <div className="pf-options" role="radiogroup" aria-describedby={describedBy}>
                {(f.options || []).map((o) => (
                  <label className={`pf-option${values[f.id] === o ? ' is-on' : ''}`} key={o}>
                    <input
                      type="radio"
                      name={id}
                      value={o}
                      checked={values[f.id] === o}
                      onChange={() => setValue(f.id, o)}
                    />
                    <span>{o}</span>
                  </label>
                ))}
              </div>
            ) : f.type === 'image' ? (
              <div className="pf-upload" aria-describedby={describedBy}>
                {values[f.id] ? (
                  <div className="pf-upload__preview">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={values[f.id]} alt={f.label} />
                    <div className="pf-upload__actions">
                      <label className="pf-upload__replace">
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => uploadImage(f.id, e.target.files?.[0])}
                        />
                        <span>{uploading[f.id] ? 'در حال بارگذاری…' : 'تغییر عکس'}</span>
                      </label>
                      <button
                        type="button"
                        className="pf-upload__remove"
                        onClick={() => setValues((v) => ({ ...v, [f.id]: '' }))}
                      >
                        حذف عکس
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="pf-upload__drop">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => uploadImage(f.id, e.target.files?.[0])}
                      disabled={Boolean(uploading[f.id])}
                    />
                    <span className="pf-upload__ico" aria-hidden="true">＋</span>
                    <span>{uploading[f.id] ? 'در حال بارگذاری…' : (f.placeholder || 'انتخاب عکس (jpg، png یا webp)')}</span>
                    <small>حداکثر ۸ مگابایت</small>
                  </label>
                )}
                {uploadError[f.id] ? <p className="pf-error" role="alert">{uploadError[f.id]}</p> : null}
              </div>
            ) : f.type === 'checkbox' ? (
              <div className="pf-options" aria-describedby={describedBy}>
                {(f.options || []).map((o) => {
                  const on = Array.isArray(values[f.id]) && values[f.id].includes(o);
                  return (
                    <label className={`pf-option${on ? ' is-on' : ''}`} key={o}>
                      <input
                        type="checkbox"
                        value={o}
                        checked={on}
                        onChange={() => toggleOption(f.id, o)}
                      />
                      <span>{o}</span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <input
                id={id}
                type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : 'text'}
                dir={f.type === 'email' || f.type === 'tel' || f.type === 'number' || f.type === 'date' ? 'ltr' : undefined}
                inputMode={f.type === 'tel' ? 'tel' : f.type === 'number' ? 'decimal' : undefined}
                min={f.type === 'number' && typeof f.min === 'number' ? f.min : undefined}
                max={f.type === 'number' && typeof f.max === 'number' ? f.max : undefined}
                maxLength={f.type === 'text' ? 500 : f.type === 'tel' ? 30 : undefined}
                autoComplete={f.type === 'tel' ? 'tel' : f.type === 'email' ? 'email' : f.type === 'text' ? 'name' : undefined}
                required={f.required}
                placeholder={f.placeholder || ''}
                aria-describedby={describedBy}
                value={values[f.id] || ''}
                onChange={(e) => setValue(f.id, e.target.value)}
              />
            )}

            {errors[f.id] ? <p className="pf-error" id={`${id}-err`} role="alert">{errors[f.id]}</p> : null}
          </div>
        );
      })}

      {error ? <p className="pf-error pf-error--form" role="alert">{error}</p> : null}

      {payment ? (
        <div className="pf-pay">
          <div className="pf-pay__row">
            <span className="pf-pay__label">
              {payment.title || 'هزینهٔ ثبت‌نام'}
              {plan && installmentPay ? <small className="pf-pay__sub">قسط اول از {plan.count.toLocaleString('fa-IR')} قسط</small> : null}
            </span>
            <span className="pf-pay__amount">
              {Number(payNow).toLocaleString('fa-IR')} <small>تومان</small>
            </span>
          </div>

          {plan ? (
            <div className="pf-inst">
              <label className="pf-inst__pick">
                <input
                  type="checkbox"
                  checked={installmentPay}
                  onChange={(e) => setInstallmentPay(e.target.checked)}
                />
                <span>
                  پرداخت اقساطی: {plan.count.toLocaleString('fa-IR')} قسط، هر{' '}
                  {plan.intervalDays.toLocaleString('fa-IR')} روز — جمع{' '}
                  {Number(payment.amount).toLocaleString('fa-IR')} تومان
                </span>
              </label>
              <p className="pf-inst__hint">
                {installmentPay
                  ? `الان فقط قسط اول (${Number(plan.first).toLocaleString('fa-IR')} تومان) پرداخت می‌شود؛ بقیه از لینک اختصاصی اقساط که بعد از ثبت نشان داده می‌شود.`
                  : `تیک را بزنید تا به‌جای کل مبلغ، اول فقط ${Number(plan.first).toLocaleString('fa-IR')} تومان پرداخت کنید.`}
              </p>
            </div>
          ) : null}

          <p className="pf-pay__note">
            {payment.optional
              ? 'پرداخت اختیاری است؛ می‌توانید بدون پرداخت هم فرم را بفرستید.'
              : 'پس از تکمیل فرم به درگاه پرداخت امن منتقل می‌شوید. ثبت‌نام شما پس از پرداخت نهایی می‌شود.'}
          </p>
        </div>
      ) : null}

      <div className="pf-actions">
        <button type="submit" className="pf-submit" disabled={sending || redirecting}>
          {redirecting ? (
            <><span className="pf-spinner" aria-hidden="true" />در حال انتقال به درگاه…</>
          ) : sending ? (
            <><span className="pf-spinner" aria-hidden="true" />در حال ارسال…</>
          ) : payment && !payment.optional ? (
            `ثبت و پرداخت ${Number(payNow).toLocaleString('fa-IR')} تومان`
          ) : (
            submitText || 'ارسال فرم'
          )}
        </button>
        <p className="pf-actions__note">با ارسال، اطلاعات شما فقط برای پیگیری همین درخواست استفاده می‌شود.</p>
      </div>
    </form>
  );
}
