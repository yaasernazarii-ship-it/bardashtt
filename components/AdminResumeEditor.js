'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { uploadFile } from '@/lib/uploadClient';
import { parseFieldOptions } from '@/lib/resumeFields';
import { PHOTO_REJECT_REASONS, PORTFOLIO_REJECT_REASONS } from '@/lib/resumeRejectReasons';

// دلیل شکست پیامک به زبان مدیر.
function smsReasonText(reason) {
  const r = String(reason || '');
  if (r === 'disabled') return 'ارسال پیامک رد در پنل خاموش است';
  if (r === 'not_configured') return 'خط پیامک پیکربندی نشده';
  if (r === 'invalid_phone') return 'شمارهٔ هنرجو معتبر نیست';
  if (r.includes('network')) return 'ارتباط با سرویس پیامک برقرار نشد';
  return r ? 'سرویس پیامک ارسال را نپذیرفت' : 'نامشخص';
}

const LOOKS = { male: [['beard', 'با ریش'], ['cleanShaven', 'بی‌ریش']], female: [['makeup', 'با میکاپ'], ['noMakeup', 'بدون میکاپ']] };
const POSES = [['front', 'تمام‌رخ'], ['profile', 'نیم‌رخ'], ['threeQuarter', 'سه‌رخ']];

const EMPTY = {
  firstName: '', lastName: '', headline: '', gender: '', city: '', birthYear: '', age: '',
  heightCm: '', weightKg: '', contactPhone: '', skills: '', bio: '', experience: '',
  showreelUrl: '', isPublic: false,
};

function rowKey() {
  return `row-${Math.random().toString(36).slice(2)}`;
}

// افزودن آیتم رسانه از راه لینک: ورودیِ کاربر همان‌طور که هست ذخیره می‌شود و
// اعتبارسنجی نهایی روی سرور انجام می‌گیرد.
function LinkAdder({ placeholder, onAdd, label }) {
  const [value, setValue] = useState('');

  function add() {
    const url = value.trim();
    if (!url) return;
    onAdd(url);
    setValue('');
  }

  return (
    <div className="rz-linkadd">
      <input
        className="form-input"
        dir="ltr"
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
      />
      <button type="button" className="btn btn--sm btn--outline" onClick={add} disabled={!value.trim()}>{label}</button>
    </div>
  );
}

// کادر دلیل رد. روی body سوار می‌شود (پرتال) تا چیدمان فرم و نوار چسبان پنل
// نتواند آن را پنهان کند، و همیشه بالای همه‌چیز دیده شود.
function RejectDialog({ target, busy, onChange, onCancel, onConfirm }) {
  const [mounted, setMounted] = useState(false);
  const [hint, setHint] = useState('');
  const selectRef = useRef(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useEffect(() => { setMounted(true); }, []);

  // این اثر فقط هنگام باز و بسته شدن کادر اجرا می‌شود، نه با هر تایپ.
  // اگر به خودِ target وابسته باشد، هر حرف یک شیء تازه می‌سازد، اثر دوباره
  // اجرا می‌شود و فوکوس را بعد از چند میلی‌ثانیه به فهرست دلیل برمی‌گرداند؛
  // نتیجه‌اش همان «پریدن تایپ» و نوشتن حرف‌به‌حرف است.
  const isOpen = !!target;
  useEffect(() => {
    if (!isOpen) return;
    setHint('');
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = setTimeout(() => selectRef.current?.focus(), 40);
    const onKey = (event) => { if (event.key === 'Escape') cancelRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  if (!mounted || !target) return null;

  const reasons = target.kind === 'photo' ? PHOTO_REJECT_REASONS : PORTFOLIO_REJECT_REASONS;

  return createPortal(
    <div
      className="rz-reject-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rz-reject-title"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}
    >
      <div className="rz-reject-modal__panel">
        <h3 id="rz-reject-title" className="rz-reject-modal__title">
          دلیل رد {target.kind === 'photo' ? 'عکس' : 'اتود'}
        </h3>
        <p className="rz-reject-modal__hint">این دلیل برای هنرجو پیامک می‌شود و در صفحهٔ او نمایش داده می‌شود.</p>

        <label className="form-group">
          <span className="form-label">دلیل *</span>
          <select
            ref={selectRef}
            className="form-input"
            value={target.reason}
            disabled={!!busy}
            onChange={(event) => { setHint(''); onChange({ ...target, reason: event.target.value }); }}
          >
            <option value="">انتخاب کنید…</option>
            {reasons.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
          </select>
        </label>

        <label className="form-group">
          <span className="form-label">توضیح تکمیلی (اختیاری)</span>
          <textarea
            className="form-input"
            rows={3}
            maxLength={300}
            value={target.note}
            disabled={!!busy}
            onChange={(event) => onChange({ ...target, note: event.target.value })}
            placeholder="مثلاً: نور از سمت چپ سایه انداخته است؛ لطفاً با نور یکدست دوباره بفرستید."
          />
        </label>

        {hint ? <p className="rz-reject-modal__error" role="alert">{hint}</p> : null}

        <div className="rz-reject-modal__actions">
          <button type="button" className="btn btn--outline" disabled={!!busy} onClick={onCancel}>انصراف</button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => {
              if (!target.reason) { setHint('ابتدا دلیل رد را از فهرست انتخاب کنید.'); selectRef.current?.focus(); return; }
              onConfirm();
            }}
          >
            {busy ? 'در حال ثبت…' : 'تأیید رد و ارسال پیامک'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function AdminResumeEditor({ resumeId, fields, onClose, onSaved, canReview = false }) {
  const [form, setForm] = useState(EMPTY);
  const [custom, setCustom] = useState({});
  const [photos, setPhotos] = useState([]);
  const [linkedPhoto, setLinkedPhoto] = useState(null);
  const [videos, setVideos] = useState([]);
  const [portfolioItems, setPortfolioItems] = useState([]);
  const [loading, setLoading] = useState(!!resumeId);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState('');
  const [rejectTarget, setRejectTarget] = useState(null); // { kind: 'photo'|'portfolio', id, reason, note }
  const [reviewNotice, setReviewNotice] = useState('');
  // پیام ثابت پایین صفحه برای نتیجهٔ بررسی؛ مدیر هرجای صفحه باشد آن را می‌بیند.
  const [toast, setToast] = useState(null); // { text, ok }
  const [uploading, setUploading] = useState('');
  const [error, setError] = useState('');
  const photoInput = useRef(null);
  const videoInput = useRef(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!resumeId) return;
    let alive = true;
    (async () => {
      let d;
      try {
        const res = await fetch(`/api/admin/resumes/${resumeId}`);
        d = await res.json();
      } catch {
        d = { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
      }
      if (!alive) return;
      if (!d.ok) { setError(d.error || 'خطا در بارگذاری رزومه.'); setLoading(false); return; }
      const r = d.resume;
      setForm({
        firstName: r.firstName || '', lastName: r.lastName || '', headline: r.headline || '',
        gender: r.gender || '', city: r.city || '', birthYear: r.birthYear ?? '', age: r.age ?? '',
        heightCm: r.heightCm ?? '', weightKg: r.weightKg ?? '', contactPhone: r.contactPhone || '',
        skills: r.skills || '', bio: r.bio || '', experience: r.experience || '',
        showreelUrl: r.showreelUrl || '', isPublic: !!r.isPublic,
      });
      setCustom(r.customValues || {});
      setLinkedPhoto(r.userId ? { url: r.profilePhotoUrl, submittedBy: r.submittedBy } : null);
      setPhotos(r.photos.map((p) => ({ ...p, key: rowKey() })));
      setVideos(r.videos.map((v) => ({ ...v, key: rowKey() })));
      setPortfolioItems(r.portfolioItems || []);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [resumeId]);

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }
  function setCustomValue(key, value) { setCustom((c) => ({ ...c, [key]: value })); }

  async function uploadInto(files, kind) {
    const list = Array.from(files || []);
    if (!list.length) return;
    if (kind === 'photo' && linkedPhoto && list.length + photos.filter((photo) => photo.approvalStatus !== 'rejected').length > 15) { setError('حداکثر ۱۵ عکس معرفی قابل ثبت است.'); return; }
    setUploading(kind);
    setError('');
    for (const file of list) {
      const d = await uploadFile(file);
      if (!d.ok) { setError(d.error || 'آپلود ناموفق بود.'); break; }
      if (kind === 'photo') setPhotos((prev) => [...prev, { key: rowKey(), url: d.url, caption: '' }]);
      else setVideos((prev) => [...prev, { key: rowKey(), url: d.url, title: '', description: '' }]);
    }
    setUploading('');
  }

  async function reviewPhoto(photo, approvalStatus, reject = null) {
    setReviewing(photo.id);
    setError('');
    try {
      const response = await fetch(`/api/admin/resumes/${resumeId}/photos/${photo.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvalStatus,
          ...(approvalStatus === 'rejected' && reject ? { reason: reject.reason, note: reject.note } : {}),
        }),
      });
      const data = await response.json();
      if (!data.ok) setToast({ text: data.error || 'بررسی عکس انجام نشد.', ok: false });
      else {
        setPhotos((previous) => previous.map((item) => item.id === photo.id
          ? { ...item, approvalStatus, rejectReason: approvalStatus === 'rejected' ? reject?.reason : null, rejectNote: approvalStatus === 'rejected' ? reject?.note : null }
          : item));
        setRejectTarget(null);
        if (approvalStatus === 'rejected') {
          const text = data.sms?.sent ? 'عکس رد شد و پیامک دلیل برای هنرجو ارسال شد.' : `عکس رد شد، ولی پیامک نرفت (${smsReasonText(data.sms?.reason)}).`;
          setReviewNotice(text);
          setToast({ text, ok: !!data.sms?.sent });
        } else {
          setToast({ text: 'عکس تأیید شد.', ok: true });
        }
      }
    } catch { setToast({ text: 'ارتباط با سرور برقرار نشد.', ok: false }); }
    setReviewing('');
  }

  async function reviewPortfolio(item, status, reject = null) {
    setReviewing(item.id);
    setError('');
    const aparatUrl = item.aparatUrl || '';
    try {
      const response = await fetch(`/api/admin/resumes/${resumeId}/portfolio/${item.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status, aparatUrl, title: item.title, description: item.description,
          ...(status === 'rejected' && reject ? { reason: reject.reason, note: reject.note } : {}),
        }),
      });
      const data = await response.json();
      if (!data.ok) setToast({ text: data.error || 'بررسی نمونه‌کار انجام نشد.', ok: false });
      else {
        setPortfolioItems((previous) => previous.map((current) => current.id === item.id ? data.item : current));
        setRejectTarget(null);
        if (status === 'rejected') {
          const text = data.sms?.sent ? 'اتود رد شد و پیامک دلیل برای هنرجو ارسال شد.' : `اتود رد شد، ولی پیامک نرفت (${smsReasonText(data.sms?.reason)}).`;
          setReviewNotice(text);
          setToast({ text, ok: !!data.sms?.sent });
        } else {
          setToast({ text: 'اتود تأیید شد.', ok: true });
        }
      }
    } catch { setToast({ text: 'ارتباط با سرور برقرار نشد.', ok: false }); }
    setReviewing('');
  }

  async function savePortfolioDetails(item) {
    setReviewing(item.id);
    setError('');
    try {
      const response = await fetch(`/api/admin/resumes/${resumeId}/portfolio/${item.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aparatUrl: item.aparatUrl || '', title: item.title, description: item.description }),
      });
      const data = await response.json();
      if (!data.ok) setError(data.error || 'ذخیرهٔ نمونه‌کار انجام نشد.');
      else setPortfolioItems((previous) => previous.map((current) => current.id === item.id ? data.item : current));
    } catch { setError('ارتباط با سرور برقرار نشد.'); }
    setReviewing('');
  }
  function move(list, setList, index, delta) {
    const next = [...list];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setList(next);
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!form.firstName.trim()) { setError('نام الزامی است.'); return; }
    if (!form.lastName.trim()) { setError('نام خانوادگی الزامی است.'); return; }

    setBusy(true);
    const payload = {
      ...form,
      customValues: custom,
      photos: photos.map((p) => ({ id: p.id, url: p.url, caption: p.caption, look: p.look, pose: p.pose })),
      videos: videos.map((v) => ({ url: v.url, title: v.title, description: v.description })),
    };
    let d;
    try {
      const res = await fetch(resumeId ? `/api/admin/resumes/${resumeId}` : '/api/admin/resumes', {
        method: resumeId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      d = await res.json();
    } catch {
      d = { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
    }
    setBusy(false);
    if (!d.ok) { setError(d.error || 'ذخیره نشد.'); return; }
    onSaved(d.resume);
  }

  if (loading) return <p style={{ color: 'var(--muted)' }}>در حال بارگذاری رزومه…</p>;

  const activeFields = fields.filter((f) => f.active);

  return (
    <form onSubmit={submit} className="rz-editor">
      <div className="rz-editor__bar">
        <button type="button" className="btn btn--sm btn--outline" onClick={onClose}>→ بازگشت به فهرست</button>
        <span className="rz-editor__title">{resumeId ? 'ویرایش رزومه' : 'رزومهٔ جدید'}</span>
        <button type="submit" className="btn btn--sm btn--dark" disabled={busy}>{busy ? 'در حال ذخیره…' : 'ذخیره رزومه'}</button>
      </div>

      <nav className="rz-editor__nav" aria-label="بخش‌های رزومه">
        <a href="#resume-personal">اطلاعات فردی</a>
        {activeFields.length > 0 && <a href="#resume-fields">فیلدهای اختصاصی</a>}
        <a href="#resume-photos">عکس‌ها</a>
        {resumeId && portfolioItems.length > 0 && <a href="#resume-portfolio">نمونه‌کارها</a>}
        <a href="#resume-videos">ویدیوها</a>
        <a href="#resume-intro">معرفی و شرایط همکاری</a>
      </nav>

      {error && <div className="alert alert--error">{error}</div>}

      <section id="resume-personal" className="rz-card">
        <div className="rz-card__head">
          <h3>اطلاعات فردی</h3>
          <p>{linkedPhoto ? 'این معرفی به حساب هنرجو متصل است؛ عکس اصلی از پروفایل حساب می‌آید.' : 'این رزومهٔ مستقل به حساب کاربری وصل نیست.'}</p>
          {linkedPhoto?.submittedBy && <p>ثبت‌کننده: <strong>{linkedPhoto.submittedBy.name}</strong>{linkedPhoto.submittedBy.phone && ` — ${linkedPhoto.submittedBy.phone}`}</p>}
        </div>
        <div className="rz-grid">
          <div className="form-group">
            <label className="form-label">نام *</label>
            <input className="form-input" value={form.firstName} onChange={(e) => set('firstName', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">نام خانوادگی *</label>
            <input className="form-input" value={form.lastName} onChange={(e) => set('lastName', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">سن</label>
            <input className="form-input" dir="ltr" value={form.age} onChange={(e) => set('age', e.target.value)} placeholder="24" />
          </div>
          <div className="form-group">
            <label className="form-label">سال تولد</label>
            <input className="form-input" dir="ltr" value={form.birthYear} onChange={(e) => set('birthYear', e.target.value)} placeholder="1380" />
          </div>
          <div className="form-group">
            <label className="form-label">جنسیت</label>
            <select className="form-input" value={form.gender} onChange={(e) => set('gender', e.target.value)}>
              <option value="">—</option>
              <option value="male">آقا</option>
              <option value="female">خانم</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">قد (سانتی‌متر)</label>
            <input className="form-input" dir="ltr" value={form.heightCm} onChange={(e) => set('heightCm', e.target.value)} placeholder="175" />
          </div>
          <div className="form-group">
            <label className="form-label">وزن (کیلوگرم)</label>
            <input className="form-input" dir="ltr" value={form.weightKg} onChange={(e) => set('weightKg', e.target.value)} placeholder="68" />
          </div>
          <div className="form-group">
            <label className="form-label">شهر</label>
            <input className="form-input" value={form.city} onChange={(e) => set('city', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">شمارهٔ تماس</label>
            <input className="form-input" dir="ltr" value={form.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder="09xxxxxxxxx" />
          </div>
          <div className="form-group rz-grid__full">
            <label className="form-label">عنوان / تخصص</label>
            <input className="form-input" value={form.headline} onChange={(e) => set('headline', e.target.value)} placeholder="بازیگر تئاتر و سینما" />
          </div>
        </div>
      </section>

      {activeFields.length > 0 && (
        <section id="resume-fields" className="rz-card">
          <div className="rz-card__head">
            <h3>فیلدهای اختصاصی</h3>
            <p>فیلدهایی که خودتان در بخش «فیلدهای رزومه» ساخته‌اید.</p>
          </div>
          <div className="rz-grid">
            {activeFields.map((f) => {
              const value = custom[f.key];
              const full = f.type === 'textarea' ? 'rz-grid__full' : '';
              return (
                <div key={f.id} className={`form-group ${full}`}>
                  <label className="form-label">{f.label}{f.required ? ' *' : ''}</label>
                  {f.type === 'textarea' ? (
                    <textarea className="form-input" rows={3} value={value ?? ''} onChange={(e) => setCustomValue(f.key, e.target.value)} />
                  ) : f.type === 'select' ? (
                    <select className="form-input" value={value ?? ''} onChange={(e) => setCustomValue(f.key, e.target.value)}>
                      <option value="">—</option>
                      {parseFieldOptions(f.options).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  ) : f.type === 'boolean' ? (
                    <label className="rz-check">
                      <input type="checkbox" checked={value === true} onChange={(e) => setCustomValue(f.key, e.target.checked)} />
                      <span>بله</span>
                    </label>
                  ) : (
                    <input
                      className="form-input"
                      dir={f.type === 'number' ? 'ltr' : undefined}
                      value={value ?? ''}
                      onChange={(e) => setCustomValue(f.key, e.target.value)}
                    />
                  )}
                  {f.hint && <span className="rz-hint">{f.hint}</span>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section id="resume-photos" className="rz-card">
        <div className="rz-card__head">
          <h3>عکس‌ها</h3>
          <p>{linkedPhoto ? 'عکس اصلی از حساب کاربری هنرجو گرفته می‌شود و جزو سقف ۱۵ عکس معرفی نیست. عکس‌های معرفی را می‌توانید تغییر دهید.' : 'عکس اول، عکس اصلی رزومه است. می‌توانید فایل بارگذاری کنید یا نشانی عکس را ثبت کنید.'}</p>
        </div>

        {linkedPhoto?.url && <div className="rz-photos"><div className="rz-photo"><a href={linkedPhoto.url} target="_blank" rel="noopener noreferrer" title="بازکردن تصویر بزرگ"><img src={linkedPhoto.url} alt="عکس حساب کاربری هنرجو" /></a><div className="rz-photo__body">عکس اصلی حساب کاربری — برای مشاهدهٔ بزرگ کلیک کنید</div></div></div>}
        {linkedPhoto && <p>{photos.filter((photo) => photo.approvalStatus !== 'rejected').length.toLocaleString('fa-IR')} از ۱۵ عکس معرفی (تأییدشده یا در انتظار بررسی)</p>}
        <div className="rz-actions">
          <input ref={photoInput} type="file" accept="image/*" multiple hidden
            onChange={(e) => { uploadInto(e.target.files, 'photo'); e.target.value = ''; }} />
          <button type="button" className="btn btn--sm btn--dark" disabled={uploading === 'photo' || (linkedPhoto && photos.filter((photo) => photo.approvalStatus !== 'rejected').length >= 15)}
            onClick={() => photoInput.current?.click()}>
            {uploading === 'photo' ? 'در حال آپلود…' : 'آپلود مستقیم عکس'}
          </button>
          <LinkAdder
            placeholder="https://… نشانی عکس"
            label="افزودن با لینک"
            onAdd={(url) => { if (linkedPhoto && photos.filter((photo) => photo.approvalStatus !== 'rejected').length >= 15) { setError('حداکثر ۱۵ عکس معرفی قابل ثبت است.'); return; } setPhotos((prev) => [...prev, { key: rowKey(), url, caption: '' }]); }}
          />
        </div>

        {photos.length === 0 ? (
          <p className="rz-empty">هنوز عکسی اضافه نشده است.</p>
        ) : (
          <div className="rz-photos">
            {photos.map((p, i) => (
              <div key={p.key} className="rz-photo">
                <a href={p.url} target="_blank" rel="noopener noreferrer" title="بازکردن تصویر بزرگ">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" />
                </a>
                <div className="rz-photo__body">
                  {!linkedPhoto && i === 0 && <span className="su-tag su-tag--grad">عکس اصلی</span>}
                  {linkedPhoto && p.id && <div className="rz-photo__actions">
                    <span className={`su-tag ${p.approvalStatus === 'approved' ? 'su-tag--ok' : p.approvalStatus === 'rejected' ? 'su-tag--muted' : 'su-tag--grad'}`}>
                      {p.approvalStatus === 'approved' ? 'تأییدشده' : p.approvalStatus === 'rejected' ? 'ردشده' : 'در انتظار تأیید'}
                    </span>
                    {canReview && p.approvalStatus === 'pending' && <>
                      <button type="button" className="btn btn--sm btn--dark" disabled={!!reviewing || busy} onClick={() => reviewPhoto(p, 'approved')}>تأیید عکس</button>
                      <button type="button" className="btn btn--sm btn--danger" disabled={!!reviewing || busy} onClick={() => setRejectTarget({ kind: 'photo', id: p.id, reason: '', note: '' })}>رد عکس</button>
                    </>}
                  </div>}
                  {linkedPhoto && <div className="rz-actions">
                    <label className="form-group"><span className="form-label">حالت چهره</span><select className="form-input" value={p.look || ''} onChange={(e) => setPhotos((prev) => prev.map((it) => it.key === p.key ? { ...it, look: e.target.value } : it))}><option value="">انتخاب کنید</option>{(LOOKS[form.gender] || []).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                    <label className="form-group"><span className="form-label">زاویه</span><select className="form-input" value={p.pose || ''} onChange={(e) => setPhotos((prev) => prev.map((it) => it.key === p.key ? { ...it, pose: e.target.value } : it))}><option value="">انتخاب کنید</option>{POSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                  </div>}
                  <input className="form-input" placeholder="توضیح عکس (اختیاری)" value={p.caption || ''}
                    onChange={(e) => setPhotos((prev) => prev.map((it) => (it.key === p.key ? { ...it, caption: e.target.value } : it)))} />
                  <div className="rz-photo__actions">
                    <button type="button" className="btn btn--sm btn--ghost" onClick={() => move(photos, setPhotos, i, -1)} disabled={i === 0}>بالا</button>
                    <button type="button" className="btn btn--sm btn--ghost" onClick={() => move(photos, setPhotos, i, 1)} disabled={i === photos.length - 1}>پایین</button>
                    <button type="button" className="btn btn--sm btn--danger" onClick={() => setPhotos((prev) => prev.filter((it) => it.key !== p.key))}>حذف</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {resumeId && portfolioItems.length > 0 && <section id="resume-portfolio" className="rz-card">
        <div className="rz-card__head"><h3>صف بررسی نمونه‌کار</h3><p>عکس تأییدشده عمومی می‌شود. برای ویدئو ابتدا لینک آپارات را ثبت و سپس انتشار را تأیید کنید.</p></div>
        <div className="rz-videos">{portfolioItems.map((item) => <div className="rz-video" key={item.id}>
          <div className="rz-video__head"><strong>{item.type === 'certificate' ? 'گواهی‌نامهٔ فارغ‌التحصیلی' : item.type === 'image' ? 'عکس نمونه‌کار' : 'ویدئوی نمونه‌کار'}</strong><span className={`su-tag ${item.status === 'approved' ? 'su-tag--ok' : item.status === 'rejected' ? 'su-tag--muted' : 'su-tag--grad'}`}>{item.status === 'approved' ? 'تأییدشده' : item.status === 'rejected' ? 'ردشده' : 'در انتظار بررسی'}</span></div>
          {item.type !== 'video' ? <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" title="بازکردن تصویر بزرگ"><img src={item.sourceUrl} alt={item.title || 'نمونه‌کار'} style={{ width: 160, maxHeight: 180, objectFit: 'cover', borderRadius: 8 }} /></a> : <a className="btn btn--sm btn--outline" href={item.sourceUrl}>دانلود فایل ویدئو</a>}
          <input className="form-input" placeholder="عنوان نمونه‌کار" value={item.title || ''} onChange={(event) => setPortfolioItems((previous) => previous.map((current) => current.id === item.id ? { ...current, title: event.target.value } : current))} />
          <textarea className="form-input" rows={2} placeholder="توضیح نمونه‌کار" value={item.description || ''} onChange={(event) => setPortfolioItems((previous) => previous.map((current) => current.id === item.id ? { ...current, description: event.target.value } : current))} />
          {item.type === 'video' && <input className="form-input" dir="ltr" placeholder="https://www.aparat.com/v/..." value={item.aparatUrl || ''} onChange={(event) => setPortfolioItems((previous) => previous.map((current) => current.id === item.id ? { ...current, aparatUrl: event.target.value } : current))} />}
          <div className="rz-photo__actions"><button type="button" className="btn btn--sm btn--outline" disabled={!!reviewing} onClick={() => savePortfolioDetails(item)}>ذخیرهٔ اطلاعات</button>{item.status === 'pending' && <><button type="button" className="btn btn--sm btn--dark" disabled={!!reviewing} onClick={() => reviewPortfolio(item, 'approved')}>تأیید انتشار</button><button type="button" className="btn btn--sm btn--danger" disabled={!!reviewing} onClick={() => setRejectTarget({ kind: 'portfolio', id: item.id, reason: '', note: '' })}>رد</button></>}</div>
        </div>)}</div>
      </section>}

      <section id="resume-videos" className="rz-card">
        <div className="rz-card__head">
          <h3>ویدیوهای رزومه</h3>
          <p>لینک آپارات یا ویو را بچسبانید، یا ویدیوی کوتاه را مستقیم بارگذاری کنید (تا ۶۰ مگابایت). برای هر ویدیو می‌توانید عنوان و توضیح بنویسید.</p>
        </div>

        <div className="rz-actions">
          <input ref={videoInput} type="file" accept="video/*" multiple hidden
            onChange={(e) => { uploadInto(e.target.files, 'video'); e.target.value = ''; }} />
          <button type="button" className="btn btn--sm btn--dark" disabled={uploading === 'video'}
            onClick={() => videoInput.current?.click()}>
            {uploading === 'video' ? 'در حال آپلود…' : 'آپلود مستقیم ویدیو'}
          </button>
          <LinkAdder
            placeholder="https://aparat.com/v/… یا کد امبد ویو"
            label="افزودن با لینک"
            onAdd={(url) => setVideos((prev) => [...prev, { key: rowKey(), url, title: '', description: '' }])}
          />
        </div>

        {videos.length === 0 ? (
          <p className="rz-empty">هنوز ویدیویی اضافه نشده است.</p>
        ) : (
          <div className="rz-videos">
            {videos.map((v, i) => (
              <div key={v.key} className="rz-video">
                <div className="rz-video__head">
                  <span className="rz-video__index"><Icon name="video" size={15} /> ویدیوی {i + 1}</span>
                  <div className="rz-photo__actions">
                    <button type="button" className="btn btn--sm btn--ghost" onClick={() => move(videos, setVideos, i, -1)} disabled={i === 0}>بالا</button>
                    <button type="button" className="btn btn--sm btn--ghost" onClick={() => move(videos, setVideos, i, 1)} disabled={i === videos.length - 1}>پایین</button>
                    <button type="button" className="btn btn--sm btn--danger" onClick={() => setVideos((prev) => prev.filter((it) => it.key !== v.key))}>حذف</button>
                  </div>
                </div>
                <input className="form-input" dir="ltr" value={v.url}
                  onChange={(e) => setVideos((prev) => prev.map((it) => (it.key === v.key ? { ...it, url: e.target.value } : it)))} />
                <input className="form-input" placeholder="عنوان ویدیو" value={v.title || ''}
                  onChange={(e) => setVideos((prev) => prev.map((it) => (it.key === v.key ? { ...it, title: e.target.value } : it)))} />
                <textarea className="form-input" rows={2} placeholder="توضیح ویدیو" value={v.description || ''}
                  onChange={(e) => setVideos((prev) => prev.map((it) => (it.key === v.key ? { ...it, description: e.target.value } : it)))} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section id="resume-intro" className="rz-card">
        <div className="rz-card__head">
          <h3>معرفی، مهارت‌ها و شرایط همکاری</h3>
        </div>
        <div className="rz-grid">
          <div className="form-group rz-grid__full">
            <label className="form-label">مهارت‌ها و شرایط همکاری (با ویرگول جدا کنید)</label>
            <input className="form-input" value={form.skills} onChange={(e) => set('skills', e.target.value)} placeholder="کار در شرایط سخت آب‌وهوایی، امکان سفر به شهرهای دیگر، سوارکاری" />
          </div>
          <div className="form-group rz-grid__full">
            <label className="form-label">معرفی کوتاه</label>
            <textarea className="form-input" rows={3} value={form.bio} onChange={(e) => set('bio', e.target.value)} />
          </div>
          <div className="form-group rz-grid__full">
            <label className="form-label">سوابق و تجربه‌ها</label>
            <textarea className="form-input" rows={5} value={form.experience} onChange={(e) => set('experience', e.target.value)} />
          </div>
          <div className="form-group rz-grid__full">
            <label className="form-label">لینک شوریل / نمونه‌کار (اختیاری)</label>
            <input className="form-input" dir="ltr" value={form.showreelUrl} onChange={(e) => set('showreelUrl', e.target.value)} placeholder="https://…" />
          </div>
        </div>
      </section>

      <section className="rz-card rz-card--foot">
        <label className="rz-check">
          <input type="checkbox" checked={form.isPublic} onChange={(e) => set('isPublic', e.target.checked)} />
          <span>این رزومه در بانک بازیگران (ویژهٔ فیلم‌سازان) نمایش داده شود</span>
        </label>
        <div className="rz-foot__actions">
          <button type="button" className="btn btn--outline" onClick={onClose}>انصراف</button>
          <button type="submit" className="btn btn--dark" disabled={busy}>{busy ? 'در حال ذخیره…' : 'ذخیره رزومه'}</button>
        </div>
      </section>

      {reviewNotice ? (
        <div className="alert alert--info" role="status" style={{ marginTop: 14 }}>{reviewNotice}</div>
      ) : null}

      {toast ? (
        <div className={`rz-toast${toast.ok ? ' is-ok' : ' is-bad'}`} role="status">
          <span>{toast.text}</span>
          <button type="button" className="rz-toast__close" onClick={() => setToast(null)} aria-label="بستن">×</button>
        </div>
      ) : null}

      {/* کادر دلیل رد روی body سوار می‌شود تا هیچ چیدمانی پنهانش نکند. */}
      <RejectDialog
        target={rejectTarget}
        busy={!!reviewing}
        onChange={setRejectTarget}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => {
          if (!rejectTarget) return;
          const reject = { reason: rejectTarget.reason, note: rejectTarget.note };
          if (rejectTarget.kind === 'photo') {
            const photo = photos.find((p) => p.id === rejectTarget.id);
            if (photo) reviewPhoto(photo, 'rejected', reject);
            else setError('این عکس دیگر در فهرست نیست؛ صفحه را دوباره بارگذاری کنید.');
          } else {
            const item = portfolioItems.find((p) => p.id === rejectTarget.id);
            if (item) reviewPortfolio(item, 'rejected', reject);
            else setError('این اتود دیگر در فهرست نیست؛ صفحه را دوباره بارگذاری کنید.');
          }
        }}
      />
    </form>
  );
}
