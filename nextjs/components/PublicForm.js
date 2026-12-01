'use client';

import { useState } from 'react';

// رندر فرم عمومی از تعریف فیلدها. اعتبارسنجی نهایی سمت سرور انجام می‌شود؛
// این‌جا فقط جلوی ارسال خالی/نامعتبر گرفته می‌شود تا کاربر رفت‌وبرگشت اضافه نکند.
export default function PublicForm({ slug, fields, submitText, successText }) {
  const [values, setValues] = useState(() => {
    const init = {};
    for (const f of fields) init[f.id] = f.type === 'checkbox' ? [] : '';
    return init;
  });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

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
    if (errors[id]) setErrors((e) => { const next = { ...e }; delete next[id]; return next; });
    if (error) setError('');
  }

  function toggleOption(id, option) {
    setValues((v) => {
      const list = Array.isArray(v[id]) ? v[id] : [];
      return { ...v, [id]: list.includes(option) ? list.filter((o) => o !== option) : [...list, option] };
    });
    if (errors[id]) setErrors((e) => { const next = { ...e }; delete next[id]; return next; });
  }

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
    return Object.keys(found).length === 0;
  }

  async function submit(e) {
    e.preventDefault();
    if (sending) return;
    if (!localCheck()) return;
    setSending(true);
    setError('');
    try {
      const res = await fetch(`/api/forms/${slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => ({}));
      if (!data.ok) {
        if (data.fields && typeof data.fields === 'object') setErrors(data.fields);
        setError(data.error || 'ارسال انجام نشد؛ دوباره تلاش کنید.');
        return;
      }
      setSent(true);
    } catch {
      setError('ارتباط با سرور برقرار نشد؛ اتصال اینترنت را بررسی کنید.');
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="pf-done" role="status">
        <span className="pf-done__ico" aria-hidden="true">✓</span>
        <p>{successText}</p>
      </div>
    );
  }

  return (
    <form className="pf-form" onSubmit={submit} noValidate>
      {fields.map((f) => {
        const id = `pf-${f.id}`;
        const describedBy = [f.help ? `${id}-help` : null, errors[f.id] ? `${id}-err` : null].filter(Boolean).join(' ') || undefined;
        return (
          <div className={`pf-field${errors[f.id] ? ' has-error' : ''}`} key={f.id}>
            <label className="pf-label" htmlFor={id}>
              {f.label}
              {f.required ? <span className="pf-req" aria-hidden="true">*</span> : null}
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
            ) : f.type === 'radio' ? (
              <div className="pf-options" role="radiogroup" aria-describedby={describedBy}>
                {(f.options || []).map((o) => (
                  <label className="pf-option" key={o}>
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
            ) : f.type === 'checkbox' ? (
              <div className="pf-options" aria-describedby={describedBy}>
                {(f.options || []).map((o) => (
                  <label className="pf-option" key={o}>
                    <input
                      type="checkbox"
                      value={o}
                      checked={Array.isArray(values[f.id]) && values[f.id].includes(o)}
                      onChange={() => toggleOption(f.id, o)}
                    />
                    <span>{o}</span>
                  </label>
                ))}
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
                autoComplete={f.type === 'tel' ? 'tel' : undefined}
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

      <button type="submit" className="pf-submit" disabled={sending}>
        {sending ? 'در حال ارسال…' : submitText || 'ارسال فرم'}
      </button>
    </form>
  );
}
