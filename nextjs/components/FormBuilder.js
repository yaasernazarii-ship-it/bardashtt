'use client';

import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon';

const FIELD_TYPES = [
  { type: 'text', label: 'متن کوتاه' },
  { type: 'textarea', label: 'متن بلند' },
  { type: 'email', label: 'ایمیل' },
  { type: 'tel', label: 'شمارهٔ تماس' },
  { type: 'number', label: 'عدد' },
  { type: 'date', label: 'تاریخ' },
  { type: 'select', label: 'انتخاب از فهرست' },
  { type: 'radio', label: 'تک‌گزینه‌ای' },
  { type: 'checkbox', label: 'چندگزینه‌ای' },
];
const CHOICE = new Set(['select', 'radio', 'checkbox']);
const STATUS_LABEL = { draft: 'پیش‌نویس', published: 'منتشرشده', closed: 'بسته' };
const dateFmt = new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

let counter = 0;
function newId() {
  counter += 1;
  return `f_${Date.now().toString(36)}${counter.toString(36)}`;
}

// ویرایشگر فرم: ساخت فیلدها، تنظیمات، پیش‌نمایش و پاسخ‌ها.
export default function FormBuilder({ id }) {
  const [form, setForm] = useState(null);
  const [fields, setFields] = useState([]);
  const [tab, setTab] = useState('build');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [responses, setResponses] = useState([]);
  const [respLoading, setRespLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => { setOrigin(window.location.origin); }, []);

  useEffect(() => {
    (async () => {
      const res = await fetch(`/api/admin/forms/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!data.ok) { setError(data.error || 'بارگذاری فرم انجام نشد.'); setLoading(false); return; }
      setForm(data.form);
      setFields(Array.isArray(data.form.fields) ? data.form.fields : []);
      setLoading(false);
    })();
  }, [id]);

  async function loadResponses() {
    setRespLoading(true);
    const res = await fetch(`/api/admin/forms/${id}/responses`);
    const data = await res.json().catch(() => ({}));
    if (data.ok) setResponses(data.responses);
    else setError(data.error || 'دریافت پاسخ‌ها انجام نشد.');
    setRespLoading(false);
  }

  useEffect(() => { if (tab === 'responses') loadResponses(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  function set(key, value) { setForm((f) => ({ ...f, [key]: value })); setSaved(''); }

  function addField(type) {
    const field = { id: newId(), type, label: FIELD_TYPES.find((t) => t.type === type)?.label || 'فیلد', required: false };
    if (CHOICE.has(type)) field.options = ['گزینهٔ اول', 'گزینهٔ دوم'];
    setFields((list) => [...list, field]);
    setSaved('');
  }

  function updateField(index, changes) {
    setFields((list) => list.map((f, i) => (i === index ? { ...f, ...changes } : f)));
    setSaved('');
  }

  function moveField(index, direction) {
    setFields((list) => {
      const next = [...list];
      const target = index + direction;
      if (target < 0 || target >= next.length) return list;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setSaved('');
  }

  function removeField(index) {
    setFields((list) => list.filter((_, i) => i !== index));
    setSaved('');
  }

  async function save(overrides = {}) {
    if (saving) return;
    setSaving(true);
    setError('');
    setSaved('');
    const payload = {
      title: form.title,
      slug: form.slug,
      description: form.description,
      status: form.status,
      submitText: form.submitText,
      successText: form.successText,
      notifyBale: form.notifyBale,
      fields,
      ...overrides,
    };
    const res = await fetch(`/api/admin/forms/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!data.ok) { setError(data.error || 'ذخیره انجام نشد.'); return; }
    setForm((f) => ({ ...f, ...overrides }));
    setSaved('ذخیره شد.');
    window.setTimeout(() => setSaved(''), 2500);
  }

  async function copyLink() {
    const url = `${origin}/f/${form.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('این لینک را کپی کنید:', url);
    }
  }

  async function markAllRead() {
    await fetch(`/api/admin/forms/${id}/responses`, { method: 'PATCH' });
    setResponses((list) => list.map((r) => ({ ...r, isRead: true })));
  }

  async function removeResponse(responseId) {
    if (!window.confirm('این پاسخ حذف شود؟')) return;
    const res = await fetch(`/api/admin/forms/${id}/responses?responseId=${encodeURIComponent(responseId)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (data.ok) setResponses((list) => list.filter((r) => r.id !== responseId));
    else setError(data.error || 'حذف پاسخ انجام نشد.');
  }

  const unread = useMemo(() => responses.filter((r) => !r.isRead).length, [responses]);

  if (loading) return <p className="fb-empty">در حال دریافت فرم…</p>;
  if (!form) return <p className="fb-alert" role="alert">{error || 'فرم پیدا نشد.'}</p>;

  return (
    <div className="fb">
      <div className="fb-head">
        <div>
          <h1 className="dash-head__title">{form.title || 'فرم بدون عنوان'}</h1>
          <p className="dash-head__sub">
            <span className={`fb-badge fb-badge--${form.status}`}>{STATUS_LABEL[form.status]}</span>
            <span dir="ltr" className="fb-head__url">/f/{form.slug}</span>
          </p>
        </div>
        <div className="fb-head__actions">
          <button type="button" className="fb-btn fb-btn--ghost" onClick={copyLink}>{copied ? 'کپی شد' : 'کپی لینک عمومی'}</button>
          {form.status === 'published' ? (
            <a href={`/f/${form.slug}`} target="_blank" rel="noopener noreferrer" className="fb-btn fb-btn--ghost">دیدن فرم</a>
          ) : null}
          {form.status === 'published' ? (
            <button type="button" className="fb-btn fb-btn--ghost" onClick={() => save({ status: 'closed' })} disabled={saving}>بستن فرم</button>
          ) : (
            <button type="button" className="fb-btn fb-btn--solid" onClick={() => save({ status: 'published' })} disabled={saving || fields.length === 0}>انتشار</button>
          )}
          <button type="button" className="fb-btn fb-btn--solid" onClick={() => save()} disabled={saving}>{saving ? 'در حال ذخیره…' : 'ذخیره'}</button>
        </div>
      </div>

      {error ? <p className="fb-alert" role="alert">{error}</p> : null}
      {saved ? <p className="fb-ok" role="status">{saved}</p> : null}

      <nav className="fb-tabs" aria-label="بخش‌های فرم">
        <button type="button" className={tab === 'build' ? 'active' : ''} onClick={() => setTab('build')}>ساخت فرم</button>
        <button type="button" className={tab === 'responses' ? 'active' : ''} onClick={() => setTab('responses')}>
          پاسخ‌ها {unread ? <span className="fb-tabs__badge">{unread.toLocaleString('fa-IR')}</span> : null}
        </button>
        <button type="button" className={tab === 'preview' ? 'active' : ''} onClick={() => setTab('preview')}>پیش‌نمایش</button>
      </nav>

      {tab === 'build' ? (
        <div className="fb-build">
          <section className="fb-card">
            <h2 className="fb-card__title">تنظیمات فرم</h2>
            <div className="fb-grid2">
              <label className="fb-field">
                <span>عنوان</span>
                <input value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={200} />
              </label>
              <label className="fb-field">
                <span>آدرس عمومی (فقط حروف انگلیسی کوچک، رقم و خط تیره)</span>
                <input dir="ltr" value={form.slug} onChange={(e) => set('slug', e.target.value)} maxLength={48} />
              </label>
            </div>
            <label className="fb-field">
              <span>توضیح کوتاه (زیر عنوان نمایش داده می‌شود)</span>
              <textarea rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={2000} />
            </label>
            <div className="fb-grid2">
              <label className="fb-field">
                <span>متن دکمهٔ ارسال</span>
                <input value={form.submitText} onChange={(e) => set('submitText', e.target.value)} maxLength={80} />
              </label>
              <label className="fb-field">
                <span>پیام پس از ارسال</span>
                <input value={form.successText} onChange={(e) => set('successText', e.target.value)} maxLength={500} />
              </label>
            </div>
            <label className="fb-check">
              <input type="checkbox" checked={form.notifyBale} onChange={(e) => set('notifyBale', e.target.checked)} />
              <span>با هر پاسخ، در بله خبر بده</span>
            </label>
          </section>

          <section className="fb-card">
            <h2 className="fb-card__title">فیلدها ({fields.length.toLocaleString('fa-IR')})</h2>

            {fields.length === 0 ? <p className="fb-empty">هنوز فیلدی اضافه نشده است.</p> : null}

            <div className="fb-fields">
              {fields.map((field, index) => (
                <article className="fb-fieldcard" key={field.id}>
                  <div className="fb-fieldcard__head">
                    <span className="fb-fieldcard__n">{(index + 1).toLocaleString('fa-IR')}</span>
                    <span className="fb-fieldcard__type">{FIELD_TYPES.find((t) => t.type === field.type)?.label || field.type}</span>
                    <div className="fb-fieldcard__tools">
                      <button type="button" onClick={() => moveField(index, -1)} disabled={index === 0} aria-label="بالا">↑</button>
                      <button type="button" onClick={() => moveField(index, 1)} disabled={index === fields.length - 1} aria-label="پایین">↓</button>
                      <button type="button" className="danger" onClick={() => removeField(index)} aria-label="حذف فیلد"><Icon name="trash" size={14} /></button>
                    </div>
                  </div>

                  <div className="fb-grid2">
                    <label className="fb-field">
                      <span>برچسب</span>
                      <input value={field.label} onChange={(e) => updateField(index, { label: e.target.value })} maxLength={200} />
                    </label>
                    <label className="fb-field">
                      <span>متن راهنما داخل کادر (اختیاری)</span>
                      <input value={field.placeholder || ''} onChange={(e) => updateField(index, { placeholder: e.target.value })} maxLength={200} />
                    </label>
                  </div>

                  <label className="fb-field">
                    <span>توضیح زیر فیلد (اختیاری)</span>
                    <input value={field.help || ''} onChange={(e) => updateField(index, { help: e.target.value })} maxLength={300} />
                  </label>

                  {CHOICE.has(field.type) ? (
                    <label className="fb-field">
                      <span>گزینه‌ها — هر خط یکی</span>
                      <textarea
                        rows={Math.min(8, Math.max(3, (field.options || []).length))}
                        value={(field.options || []).join('\n')}
                        onChange={(e) => updateField(index, { options: e.target.value.split('\n').map((o) => o.trim()).filter(Boolean) })}
                      />
                    </label>
                  ) : null}

                  {field.type === 'number' ? (
                    <div className="fb-grid2">
                      <label className="fb-field">
                        <span>کمینه (اختیاری)</span>
                        <input dir="ltr" type="number" value={field.min ?? ''} onChange={(e) => updateField(index, { min: e.target.value === '' ? undefined : Number(e.target.value) })} />
                      </label>
                      <label className="fb-field">
                        <span>بیشینه (اختیاری)</span>
                        <input dir="ltr" type="number" value={field.max ?? ''} onChange={(e) => updateField(index, { max: e.target.value === '' ? undefined : Number(e.target.value) })} />
                      </label>
                    </div>
                  ) : null}

                  <label className="fb-check">
                    <input type="checkbox" checked={field.required === true} onChange={(e) => updateField(index, { required: e.target.checked })} />
                    <span>پر کردن این فیلد الزامی است</span>
                  </label>
                </article>
              ))}
            </div>

            <div className="fb-add">
              <span>افزودن فیلد:</span>
              {FIELD_TYPES.map((t) => (
                <button type="button" key={t.type} onClick={() => addField(t.type)}>{t.label}</button>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'preview' ? (
        <section className="fb-card">
          <h2 className="fb-card__title">پیش‌نمایش</h2>
          <div className="fb-preview">
            <h3>{form.title}</h3>
            {form.description ? <p className="fb-preview__desc">{form.description}</p> : null}
            {fields.map((field) => (
              <div className="fb-preview__field" key={field.id}>
                <span className="fb-preview__label">
                  {field.label}
                  {field.required ? <b aria-hidden="true"> *</b> : null}
                </span>
                {field.help ? <small>{field.help}</small> : null}
                {CHOICE.has(field.type) ? (
                  <div className="fb-preview__options">
                    {(field.options || []).map((o) => <span key={o}>{o}</span>)}
                  </div>
                ) : field.type === 'textarea' ? (
                  <div className="fb-preview__box" style={{ height: 84 }} />
                ) : (
                  <div className="fb-preview__box">{field.placeholder || ''}</div>
                )}
              </div>
            ))}
            <div className="fb-preview__submit">{form.submitText || 'ارسال فرم'}</div>
          </div>
        </section>
      ) : null}

      {tab === 'responses' ? (
        <section className="fb-card">
          <div className="fb-card__head">
            <h2 className="fb-card__title">پاسخ‌ها</h2>
            <div className="fb-card__tools">
              <button type="button" className="fb-btn fb-btn--ghost" onClick={markAllRead} disabled={!unread}>همه خوانده شد</button>
              <a className="fb-btn fb-btn--ghost" href={`/api/admin/forms/${id}/responses?format=csv`}>خروجی اکسل</a>
              <button type="button" className="fb-btn fb-btn--ghost" onClick={loadResponses}>تازه‌سازی</button>
            </div>
          </div>

          {respLoading ? <p className="fb-empty">در حال دریافت…</p> : responses.length === 0 ? (
            <p className="fb-empty">هنوز پاسخی ثبت نشده است.</p>
          ) : (
            <div className="fb-tablewrap">
              <table className="fb-table">
                <thead>
                  <tr>
                    <th>تاریخ</th>
                    {fields.map((f) => <th key={f.id}>{f.label}</th>)}
                    <th aria-label="عملیات" />
                  </tr>
                </thead>
                <tbody>
                  {responses.map((r) => {
                    const data = r.data && typeof r.data === 'object' ? r.data : {};
                    return (
                      <tr key={r.id} className={r.isRead ? '' : 'is-unread'}>
                        <td className="fb-table__date">{dateFmt.format(new Date(r.createdAt))}</td>
                        {fields.map((f) => {
                          const value = data[f.id];
                          const text = Array.isArray(value) ? value.join('، ') : value === undefined || value === '' ? '—' : String(value);
                          return <td key={f.id} title={text}>{text}</td>;
                        })}
                        <td>
                          <button type="button" className="fb-btn fb-btn--danger" onClick={() => removeResponse(r.id)} aria-label="حذف پاسخ">
                            <Icon name="trash" size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
