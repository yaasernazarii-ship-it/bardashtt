'use client';

import { useCallback, useEffect, useState } from 'react';

// آموزش پاسخ‌گوی ۲۴ ساعته.
//
// این تب دو چیز را نشان می‌دهد: پرسش‌هایی که ربات نتوانست جواب بدهد، و
// پاسخ‌هایی که مدیر برایشان نوشته. هر پاسخ نوشته‌شده پیش از جست‌وجوی عمومی
// سایت بررسی می‌شود؛ یعنی ربات بدون هیچ سرویس هوش مصنوعی، با گذشت زمان
// دقیق‌تر می‌شود.

const EMPTY = { id: '', question: '', keywords: '', answer: '', url: '' };

export default function AdminBotTraining() {
  const [answers, setAnswers] = useState([]);
  const [unknowns, setUnknowns] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [unknownQuestion, setUnknownQuestion] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/bot-answers');
      const data = await res.json();
      if (data.ok) {
        setAnswers(data.answers || []);
        setUnknowns(data.unknowns || []);
      } else {
        setError(data.error || 'خطا در دریافت اطلاعات.');
      }
    } catch {
      setError('خطا در دریافت اطلاعات.');
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  function startFromUnknown(question) {
    setForm({ ...EMPTY, question });
    setUnknownQuestion(question);
    setError(''); setNotice('');
    setTimeout(() => document.getElementById('bot-answer-text')?.focus(), 60);
  }

  function startEdit(a) {
    setForm({ id: a.id, question: a.question, keywords: a.keywords, answer: a.answer, url: a.url });
    setUnknownQuestion('');
    setError(''); setNotice('');
    setTimeout(() => document.getElementById('bot-answer-text')?.focus(), 60);
  }

  function reset() {
    setForm(EMPTY);
    setUnknownQuestion('');
    setError('');
  }

  async function save() {
    if (saving) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const editing = Boolean(form.id);
      const res = await fetch('/api/admin/bot-answers', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, unknownQuestion: unknownQuestion || undefined }),
      });
      const data = await res.json();
      if (data.ok) {
        setNotice(editing ? 'پاسخ ویرایش شد.' : 'پاسخ ذخیره شد؛ از این به بعد پاسخ‌گو همین را می‌گوید.');
        setForm(EMPTY);
        setUnknownQuestion('');
        load();
      } else {
        setError(data.error || 'ذخیره نشد.');
      }
    } catch {
      setError('ذخیره نشد.');
    }
    setSaving(false);
  }

  async function remove(id) {
    setError(''); setNotice('');
    try {
      const res = await fetch(`/api/admin/bot-answers?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.ok) { setNotice('پاسخ حذف شد.'); load(); } else setError(data.error || 'حذف نشد.');
    } catch { setError('حذف نشد.'); }
  }

  async function dismissUnknown(id) {
    setError('');
    try {
      const res = await fetch(`/api/admin/bot-answers?unknownId=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) load();
    } catch { /* silent */ }
  }

  async function togglePublished(a) {
    try {
      const res = await fetch('/api/admin/bot-answers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: a.id, published: !a.published }),
      });
      if (res.ok) load();
    } catch { /* silent */ }
  }

  return (
    <div className="bot-train">
      <div className="bot-train__grid">
        <section className="bot-train__card">
          <h3 className="bot-train__title">پرسش‌های بی‌پاسخ</h3>
          <p className="bot-train__hint">
            این‌ها پرسش‌هایی‌اند که پاسخ‌گو در سایت پیدا نکرد. برای هرکدام پاسخ بنویسید تا دیگر بی‌جواب نماند.
          </p>
          {loading ? <p className="bot-train__empty">در حال بارگذاری…</p> : null}
          {!loading && unknowns.length === 0 ? (
            <p className="bot-train__empty">پرسش بی‌پاسخی ثبت نشده است.</p>
          ) : null}
          <ul className="bot-train__list">
            {unknowns.map((u) => (
              <li key={u.id} className="bot-train__item">
                <div className="bot-train__item-main">
                  <span className="bot-train__q">{u.question}</span>
                  <span className="bot-train__count">{u.count.toLocaleString('fa-IR')} بار</span>
                </div>
                <div className="bot-train__actions">
                  <button type="button" className="btn btn--sm btn--dark" onClick={() => startFromUnknown(u.question)}>پاسخ بده</button>
                  <button type="button" className="btn btn--sm" onClick={() => dismissUnknown(u.id)}>نادیده بگیر</button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="bot-train__card">
          <h3 className="bot-train__title">{form.id ? 'ویرایش پاسخ' : 'آموزش پاسخ جدید'}</h3>
          <p className="bot-train__hint">
            پرسش را همان‌طور بنویسید که بازدیدکننده می‌پرسد. پاسخ فقط از اطلاعات درست خودتان باشد؛ پاسخ‌گو عیناً همین را می‌گوید.
          </p>
          <label className="bot-train__label">پرسش نمونه</label>
          <input
            className="bot-train__input"
            value={form.question}
            onChange={(e) => setForm({ ...form, question: e.target.value })}
            placeholder="مثلاً: کلاس‌ها چند جلسه است؟"
          />
          <label className="bot-train__label">واژه‌های کلیدی (اختیاری)</label>
          <input
            className="bot-train__input"
            value={form.keywords}
            onChange={(e) => setForm({ ...form, keywords: e.target.value })}
            placeholder="مثلاً: جلسه، طول دوره، مدت"
          />
          <label className="bot-train__label">پاسخ</label>
          <textarea
            id="bot-answer-text"
            className="bot-train__input bot-train__textarea"
            rows={5}
            value={form.answer}
            onChange={(e) => setForm({ ...form, answer: e.target.value })}
            placeholder="پاسخ دقیق و کوتاه…"
          />
          <label className="bot-train__label">آدرس صفحهٔ مرتبط (اختیاری)</label>
          <input
            className="bot-train__input"
            dir="ltr"
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
            placeholder="/courses"
          />
          {error ? <div className="alert alert--error" style={{ marginTop: 10 }}>{error}</div> : null}
          {notice ? <div className="alert alert--success" style={{ marginTop: 10 }}>{notice}</div> : null}
          <div className="bot-train__form-actions">
            <button type="button" className="btn btn--dark" disabled={saving} onClick={save}>
              {saving ? 'در حال ذخیره…' : form.id ? 'ذخیرهٔ ویرایش' : 'ذخیره و آموزش'}
            </button>
            {form.id || form.question ? (
              <button type="button" className="btn" onClick={reset}>انصراف</button>
            ) : null}
          </div>
        </section>
      </div>

      <section className="bot-train__card">
        <h3 className="bot-train__title">پاسخ‌های آموخته‌شده ({answers.length.toLocaleString('fa-IR')})</h3>
        <p className="bot-train__hint">این پاسخ‌ها پیش از متن عمومی سایت بررسی می‌شوند. با خاموش‌کردن، پاسخ‌گو دوباره از متن سایت جواب می‌دهد.</p>
        {answers.length === 0 ? <p className="bot-train__empty">هنوز پاسخی آموزش داده نشده است.</p> : null}
        <ul className="bot-train__list">
          {answers.map((a) => (
            <li key={a.id} className="bot-train__item">
              <div className="bot-train__item-main">
                <span className="bot-train__q">{a.question}</span>
                <span className="bot-train__answer">{a.answer}</span>
                <span className="bot-train__meta">
                  {a.published ? 'فعال' : 'خاموش'} · {a.hits.toLocaleString('fa-IR')} بار استفاده
                  {a.url ? ` · ${a.url}` : ''}
                </span>
              </div>
              <div className="bot-train__actions">
                <button type="button" className="btn btn--sm" onClick={() => startEdit(a)}>ویرایش</button>
                <button type="button" className="btn btn--sm" onClick={() => togglePublished(a)}>{a.published ? 'خاموش کن' : 'روشن کن'}</button>
                <button type="button" className="btn btn--sm" onClick={() => remove(a.id)}>حذف</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
