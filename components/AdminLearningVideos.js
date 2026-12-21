'use client';

import { useEffect, useRef, useState } from 'react';

// ابعاد و مدت ویدئو در مرورگر خوانده می‌شود (سرور ffprobe ندارد) تا کارت سایت
// نسبت درست داشته باشد و دادهٔ ساختاریافتهٔ گوگل مدت ویدئو را بداند.
function readVideoMeta(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement('video');
    let done = false;
    const finish = (meta) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      resolve(meta);
    };
    el.preload = 'metadata';
    el.onloadedmetadata = () => finish({
      width: el.videoWidth || null,
      height: el.videoHeight || null,
      duration: Number.isFinite(el.duration) ? Math.round(el.duration) : null,
    });
    el.onerror = () => finish({ width: null, height: null, duration: null });
    // اگر مرورگر فایل را نتوانست بخواند، آپلود را معطل نکنیم.
    setTimeout(() => finish({ width: null, height: null, duration: null }), 8000);
    el.src = url;
  });
}

const fa = (n) => Number(n || 0).toLocaleString('fa-IR');
const durationText = (sec) => {
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${fa(m)}:${String(s).padStart(2, '0').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])}` : `${fa(s)} ثانیه`;
};
const dateText = (v) => (v ? new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(v)) : '');

const CHANNEL_LABEL = { bale: 'بله', eitaa: 'ایتا', rubika: 'روبیکا' };

export default function AdminLearningVideos() {
  const [videos, setVideos] = useState([]);
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState(null);
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const fileRef = useRef(null);

  async function load() {
    try {
      const res = await fetch('/api/admin/learning-videos');
      const data = await res.json();
      if (!data.ok) { setError(data.error || 'دریافت فهرست ویدئوها ممکن نشد.'); }
      else { setVideos(data.videos); setChannels(data.channels || []); }
    } catch { setError('ارتباط با سرور برقرار نشد.'); }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function submit(event) {
    event.preventDefault();
    setError(''); setNotice('');
    if (!title.trim()) { setError('عنوان ویدئو را بنویسید؛ همین عنوان در سایت دیده می‌شود.'); return; }
    if (!file) { setError('فایل ویدئو را انتخاب کنید.'); return; }
    setBusy(true); setProgress('در حال خواندن مشخصات ویدئو…');
    const meta = await readVideoMeta(file);
    setProgress(caption.trim() ? 'در حال آپلود و ارسال به کانال‌ها…' : 'در حال آپلود…');

    const body = new FormData();
    body.set('file', file);
    body.set('title', title.trim());
    body.set('caption', caption.trim());
    body.set('publish', publish ? '1' : '0');
    if (meta.width) body.set('width', String(meta.width));
    if (meta.height) body.set('height', String(meta.height));
    if (meta.duration) body.set('duration', String(meta.duration));

    try {
      const res = await fetch('/api/admin/learning-videos', { method: 'POST', body });
      const data = await res.json().catch(() => null);
      if (!data) { setError('پاسخ سرور خوانده نشد؛ احتمالاً حجم فایل بیشتر از حد مجاز است.'); }
      else if (!data.ok) { setError(data.error || 'ثبت ویدئو انجام نشد.'); }
      else {
        const sent = (data.channels || []).filter((c) => c.ok);
        const failed = (data.channels || []).filter((c) => !c.ok && !c.skipped);
        let msg = 'ویدئو ثبت شد و در سایت منتشر شد.';
        if (data.channels) {
          msg += sent.length ? ` ارسال به ${sent.map((c) => CHANNEL_LABEL[c.key] || c.key).join('، ')} انجام شد.` : ' به هیچ کانالی ارسال نشد.';
          if (failed.length) msg += ` ناموفق: ${failed.map((c) => CHANNEL_LABEL[c.key] || c.key).join('، ')}.`;
        }
        setNotice(msg);
        setTitle(''); setCaption(''); setFile(null);
        if (fileRef.current) fileRef.current.value = '';
        await load();
      }
    } catch { setError('ارتباط با سرور برقرار نشد.'); }
    setBusy(false); setProgress('');
  }

  async function patch(video, payload, okMessage) {
    setError(''); setNotice('');
    try {
      const res = await fetch(`/api/admin/learning-videos/${video.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.ok) { setError(data.error || 'ذخیره انجام نشد.'); return; }
      setVideos((prev) => prev.map((v) => (v.id === video.id ? data.video : v)));
      if (okMessage) setNotice(okMessage);
    } catch { setError('ارتباط با سرور برقرار نشد.'); }
  }

  async function resend(video) {
    if (!video.caption) { setError('برای ارسال به کانال، اول کپشن را ذخیره کنید.'); return; }
    if (!window.confirm('این ویدئو دوباره در همهٔ کانال‌ها منتشر می‌شود. ادامه می‌دهید؟')) return;
    setError(''); setNotice('در حال ارسال به کانال‌ها…');
    try {
      const res = await fetch(`/api/admin/learning-videos/${video.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resend: true }),
      });
      const data = await res.json();
      if (!data.ok) { setError(data.error || 'ارسال انجام نشد.'); setNotice(''); return; }
      setVideos((prev) => prev.map((v) => (v.id === video.id ? data.video : v)));
      const ok = (data.channels || []).filter((c) => c.ok).length;
      setNotice(ok ? `ارسال دوباره به ${fa(ok)} کانال انجام شد.` : 'هیچ کانالی ارسال را نپذیرفت.');
    } catch { setError('ارتباط با سرور برقرار نشد.'); setNotice(''); }
  }

  async function remove(video) {
    if (!window.confirm(`ویدئوی «${video.title}» از سایت حذف شود؟ این کار برگشت‌پذیر نیست.`)) return;
    try {
      const res = await fetch(`/api/admin/learning-videos/${video.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!data.ok) { setError(data.error || 'حذف انجام نشد.'); return; }
      setVideos((prev) => prev.filter((v) => v.id !== video.id));
      setNotice('ویدئو حذف شد.');
    } catch { setError('ارتباط با سرور برقرار نشد.'); }
  }

  return (
    <div className="lv-admin">
      <div className="lv-admin__head">
        <h2>ویدئوهای آموزشی کوتاه</h2>
        <p>
          ویدئوهای کوتاه عمودی (مثل ریلز) برای صفحهٔ «دوره‌های غیرحضوری». <strong>عنوان</strong> در سایت دیده می‌شود؛
          <strong> کپشن فقط به کانال‌ها می‌رود</strong> و هیچ‌جای سایت نمایش داده نمی‌شود.
        </p>
        <p className="lv-admin__channels">
          کانال‌های فعال: {channels.length ? channels.map((c) => c.label).join('، ') : 'هیچ کانالی پیکربندی نشده است.'}
        </p>
      </div>

      <form className="lv-form" onSubmit={submit}>
        <label className="form-group">
          <span className="form-label">عنوان ویدئو (در سایت نمایش داده می‌شود) *</span>
          <input className="form-input" value={title} maxLength={160} disabled={busy}
            onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: تمرین بیان — نفس و تشدید" />
        </label>

        <label className="form-group">
          <span className="form-label">کپشن (فقط برای انتشار در کانال‌ها؛ در سایت دیده نمی‌شود)</span>
          <textarea className="form-input" rows={4} value={caption} maxLength={1000} disabled={busy}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="متن همراه ویدئو در بله، ایتا و روبیکا…" />
          <span className="lv-hint">{fa(caption.length)} از ۱۰۰۰ نویسه — اگر خالی بماند، ویدئو فقط در سایت منتشر می‌شود.</span>
        </label>

        <label className="form-group">
          <span className="form-label">فایل ویدئو (MP4 / WebM / MOV — حداکثر ۳۰ مگابایت) *</span>
          <input ref={fileRef} className="form-input" type="file" accept="video/mp4,video/webm,video/quicktime"
            disabled={busy} onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <span className="lv-hint">ویدئوی عمودی کوتاه؛ نسبت ۹:۱۶ (مثل ریلز) بهترین نمایش را در سایت دارد.</span>
        </label>

        <label className="lv-check">
          <input type="checkbox" checked={publish} disabled={busy} onChange={(e) => setPublish(e.target.checked)} />
          <span>همین حالا در سایت منتشر شود</span>
        </label>

        <div className="lv-form__actions">
          <button className="btn btn--dark" disabled={busy}>{busy ? (progress || 'در حال ارسال…') : 'آپلود و انتشار'}</button>
        </div>
      </form>

      {error ? <div className="alert alert--error" role="alert">{error}</div> : null}
      {notice ? <div className="alert alert--info" role="status">{notice}</div> : null}

      {loading ? <p className="lv-empty">در حال بارگذاری…</p> : null}
      {!loading && videos.length === 0 ? <p className="lv-empty">هنوز ویدئویی آپلود نشده است.</p> : null}

      <div className="lv-list">
        {videos.map((video) => (
          <article className="lv-item" key={video.id}>
            <video className="lv-item__player" src={video.videoUrl} controls preload="metadata" playsInline />
            <div className="lv-item__body">
              <div className="lv-item__top">
                <strong>{video.title}</strong>
                <span className={`su-tag ${video.published ? 'su-tag--ok' : 'su-tag--muted'}`}>
                  {video.published ? 'در سایت منتشرشده' : 'منتشرنشده'}
                </span>
              </div>
              <p className="lv-item__meta">
                {dateText(video.createdAt)}
                {video.durationSec ? ` · ${durationText(video.durationSec)}` : ''}
                {video.width && video.height ? ` · ${fa(video.width)}×${fa(video.height)}` : ''}
              </p>

              <div className="lv-item__channels">
                {['bale', 'eitaa', 'rubika'].map((key) => {
                  const sentAt = video[`${key}SentAt`];
                  return (
                    <span key={key} className={`su-tag ${sentAt ? 'su-tag--ok' : 'su-tag--muted'}`}>
                      {CHANNEL_LABEL[key]}: {sentAt ? 'ارسال شد' : 'ارسال نشده'}
                    </span>
                  );
                })}
              </div>

              <label className="form-group">
                <span className="form-label">کپشن کانال (در سایت نمایش داده نمی‌شود)</span>
                <textarea className="form-input" rows={3} defaultValue={video.caption || ''} maxLength={1000}
                  onBlur={(e) => {
                    const next = e.target.value.trim();
                    if (next !== (video.caption || '')) patch(video, { caption: next }, 'کپشن ذخیره شد.');
                  }} />
              </label>

              <div className="lv-item__actions">
                <button type="button" className="btn btn--sm btn--outline" onClick={() => patch(video, { published: !video.published }, video.published ? 'از سایت برداشته شد.' : 'در سایت منتشر شد.')}>
                  {video.published ? 'برداشتن از سایت' : 'انتشار در سایت'}
                </button>
                <button type="button" className="btn btn--sm btn--dark" onClick={() => resend(video)}>ارسال دوباره به کانال‌ها</button>
                <button type="button" className="btn btn--sm btn--danger" onClick={() => remove(video)}>حذف</button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
