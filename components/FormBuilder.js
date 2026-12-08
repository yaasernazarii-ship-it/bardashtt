'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import { shareOrigin } from '@/lib/shareOrigin';
import { uploadFile } from '@/lib/uploadClient';

// فیلدی که شمارهٔ پاسخ‌دهنده را نگه می‌دارد: فیلد «شمارهٔ تماس» یا فیلد متنی‌ای که
// برچسبش به موبایل/تلفن/شماره اشاره دارد؛ سرور هم همین قاعده را برای پیامک دارد.
const PHONE_LABEL = /(موبایل|همراه|تلفن|تماس|شماره|phone|mobile|tel)/i;
function isPhoneField(f) {
  return f && (f.type === 'tel' || (f.type === 'text' && PHONE_LABEL.test(String(f.label || ''))));
}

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
  { type: 'image', label: 'آپلود عکس' },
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
export default function FormBuilder({ id, initial = null }) {
  const [form, setForm] = useState(initial);
  const [fields, setFields] = useState(() => (initial && Array.isArray(initial.fields) ? initial.fields : []));
  const [tab, setTab] = useState('build');
  const [loading, setLoading] = useState(!initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [copied, setCopied] = useState(false);
  const [posterBusy, setPosterBusy] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => { setOrigin(shareOrigin()); }, []);

  // فرم از سرور آمده؛ فقط اگر نبود یک بار از API می‌خوانیم.
  useEffect(() => {
    if (initial) return;
    (async () => {
      const res = await fetch(`/api/admin/forms/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!data.ok) { setError(data.error || 'بارگذاری فرم انجام نشد.'); setLoading(false); return; }
      setForm(data.form);
      setFields(Array.isArray(data.form.fields) ? data.form.fields : []);
      setLoading(false);
    })();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps


  function set(key, value) { setForm((f) => ({ ...f, [key]: value })); setSaved(''); }

  // برای هشدار پیامک: آیا فرم فیلدی دارد که شمارهٔ پاسخ‌دهنده را نگه می‌دارد؟
  const hasPhoneField = fields.some(isPhoneField);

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

  // پوستر فرم: عکس عمودی/افقی ورکشاپ که بالای فرم عمومی دیده می‌شود.
  async function uploadPoster(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPosterBusy(true);
    setError('');
    // پوستر بدون برش و با نسبت اصلی خودش ذخیره می‌شود.
    const data = await uploadFile(file, { poster: true });
    setPosterBusy(false);
    if (data.ok) set('posterImage', data.url);
    else setError(data.error || 'بارگذاری پوستر انجام نشد.');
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
      posterImage: form.posterImage || '',
      smsToRespondent: Boolean(form.smsToRespondent),
      smsWorkshop: form.smsWorkshop || '',
      paymentEnabled: Boolean(form.paymentEnabled),
      paymentAmount: form.paymentAmount || '',
      paymentTitle: form.paymentTitle || '',
      paymentOptional: Boolean(form.paymentOptional),
      paymentInstallments: form.paymentInstallments || 1,
      paymentIntervalDays: form.paymentIntervalDays || 30,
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
        <Link href={`/dashboard/admin/forms/${id}/responses`} className="fb-tabs__link">
          پاسخ‌ها {form.responses ? <span className="fb-tabs__badge">{form.responses.toLocaleString('fa-IR')}</span> : null}
        </Link>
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
            <div className="fb-field">
              <span>پوستر فرم (بالای فرم عمومی دیده می‌شود)</span>
              <input type="file" accept="image/*" className="fb-file" onChange={uploadPoster} disabled={posterBusy} />
              {posterBusy ? <small className="fb-help">در حال بارگذاری…</small> : null}
              {form.posterImage ? (
                <div className="fb-poster">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={form.posterImage} alt="پوستر فرم" />
                  <button type="button" className="fb-btn fb-btn--ghost" onClick={() => set('posterImage', '')}>حذف پوستر</button>
                </div>
              ) : (
                <small className="fb-help">پوستر کامل و بدون برش نمایش داده می‌شود؛ هر نسبتی (عمودی، مربع یا افقی) قابل قبول است. پیشنهاد: عرض ۱۶۰۰ پیکسل.</small>
              )}
            </div>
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
            <label className="fb-check">
              <input
                type="checkbox"
                checked={Boolean(form.smsToRespondent)}
                onChange={(e) => set('smsToRespondent', e.target.checked)}
              />
              <span>پس از ثبت، پیامک تأیید به شمارهٔ واردشده در فرم برود (پیش‌فرض روشن)</span>
            </label>
            {form.smsToRespondent && !hasPhoneField ? (
              <p className="fb-alert" role="alert">
                فرم هیچ فیلد شماره‌ای (شمارهٔ تماس یا فیلد متنیِ موبایل/تلفن) ندارد؛ بدون آن پیامکی ارسال نمی‌شود. یکی اضافه کنید.
              </p>
            ) : null}
            {form.smsToRespondent ? (
              <label className="fb-field">
                <span>نام ورکشاپ در متن پیامک (خالی = عنوان همین فرم)</span>
                <input
                  value={form.smsWorkshop || ''}
                  onChange={(e) => set('smsWorkshop', e.target.value)}
                  placeholder="ورکشاپ بازیگری"
                  maxLength={120}
                />
              </label>
            ) : null}
            <div className="fb-note">
              <Icon name="chat" size={16} />
              <p>
                متن پیامک را در پنل ←{' '}
                <Link href="/dashboard/admin/content#formSms">«متن‌های سایت»</Link> ← «پیامک تأیید فرم‌ها»
                می‌توانید عوض کنید.
              </p>
            </div>
          </section>

          <section className="fb-card">
            <h2 className="fb-card__title">پرداخت و شهریه</h2>
            <p className="fb-help">
              با فعال‌کردن این بخش، پاسخ‌دهنده پس از تکمیل فرم به درگاه پرداخت منتقل می‌شود.
              ثبت‌نام فقط پس از پرداخت موفق نهایی می‌شود و وضعیت هر نفر در «پاسخ‌ها» دیده می‌شود.
            </p>
            <label className="fb-check">
              <input
                type="checkbox"
                checked={Boolean(form.paymentEnabled)}
                onChange={(e) => {
                  set('paymentEnabled', e.target.checked);
                  if (e.target.checked && !form.paymentAmount) set('paymentAmount', 500000);
                }}
              />
              <span>این فرم پرداخت دارد (مثلاً شهریهٔ ورکشاپ)</span>
            </label>

            {form.paymentEnabled ? (
              <>
                <div className="fb-grid2">
                  <label className="fb-field">
                    <span>مبلغ (تومان)</span>
                    <input
                      dir="ltr"
                      inputMode="numeric"
                      value={form.paymentAmount ?? ''}
                      onChange={(e) => set('paymentAmount', String(e.target.value).replace(/[^\d]/g, ''))}
                      placeholder="500000"
                      maxLength={12}
                    />
                  </label>
                  <label className="fb-field">
                    <span>بابت پرداخت (روی فرم و درگاه دیده می‌شود)</span>
                    <input
                      value={form.paymentTitle || ''}
                      onChange={(e) => set('paymentTitle', e.target.value)}
                      placeholder="شهریهٔ ورکشاپ بازیگری"
                      maxLength={120}
                    />
                  </label>
                </div>
                {form.paymentAmount && Number(form.paymentAmount) > 0 ? (
                  <p className="fb-help">
                    مبلغ نمایش‌داده‌شده به کاربر: <strong>{Number(form.paymentAmount).toLocaleString('fa-IR')} تومان</strong>
                  </p>
                ) : (
                  <p className="fb-alert" role="alert">مبلغ را وارد کنید؛ پرداخت بدون مبلغ ذخیره نمی‌شود.</p>
                )}
                <label className="fb-check">
                  <input
                    type="checkbox"
                    checked={Boolean(form.paymentOptional)}
                    onChange={(e) => set('paymentOptional', e.target.checked)}
                  />
                  <span>پرداخت اختیاری است (فرم بدون پرداخت هم ثبت می‌شود)</span>
                </label>

                <div className="fb-grid2">
                  <label className="fb-field">
                    <span>تعداد اقساط (۱ = پرداخت یک‌جا)</span>
                    <input
                      dir="ltr"
                      type="number"
                      min={1}
                      max={24}
                      value={form.paymentInstallments || 1}
                      onChange={(e) => set('paymentInstallments', Number(e.target.value) || 1)}
                    />
                  </label>
                  <label className="fb-field">
                    <span>فاصلهٔ اقساط بعدی (روز)</span>
                    <input
                      dir="ltr"
                      type="number"
                      min={1}
                      max={365}
                      value={form.paymentIntervalDays || 30}
                      onChange={(e) => set('paymentIntervalDays', Number(e.target.value) || 30)}
                      disabled={Number(form.paymentInstallments || 1) <= 1}
                    />
                  </label>
                </div>

                {Number(form.paymentInstallments || 1) > 1 && Number(form.paymentAmount) > 0 ? (
                  <p className="fb-help">
                    هر قسط:{' '}
                    <strong>
                      {Math.floor(Number(form.paymentAmount) / Number(form.paymentInstallments)).toLocaleString('fa-IR')}
                      {Number(form.paymentAmount) % Number(form.paymentInstallments) ? ' (قسط آخر کمی بیشتر)' : ''} تومان
                    </strong>
                    {' '}— قسط اول هنگام ثبت‌نام، بقیه هر {Number(form.paymentIntervalDays || 30).toLocaleString('fa-IR')} روز از لینک اختصاصی اقساط پرداخت می‌شوند.
                  </p>
                ) : null}
              </>
            ) : null}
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
            {form.paymentEnabled && Number(form.paymentAmount) > 0 ? (
              <div className="fb-preview__field">
                <span className="fb-preview__label">{form.paymentTitle || 'هزینهٔ ثبت‌نام'}</span>
                <div className="fb-preview__box">
                  {Number(form.paymentAmount).toLocaleString('fa-IR')} تومان
                </div>
              </div>
            ) : null}
            <div className="fb-preview__submit">
              {form.paymentEnabled && Number(form.paymentAmount) > 0 && !form.paymentOptional
                ? `ثبت و پرداخت ${Number(form.paymentAmount).toLocaleString('fa-IR')} تومان`
                : (form.submitText || 'ارسال فرم')}
            </div>
          </div>
        </section>
      ) : null}

    </div>
  );
}
