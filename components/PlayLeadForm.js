'use client';

import { useState } from 'react';

// فرم اختیاری بعد از گزارش. هیچ رضایتی پیش‌فرض روشن نیست و تبلیغات از بقیه
// جدا است؛ رد کردن هر کدام هیچ اثری روی بقیه ندارد.
export default function PlayLeadForm({ resultToken }) {
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [report, setReport] = useState(false);
  const [consult, setConsult] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!phone.trim()) { setError('شمارهٔ موبایل را وارد کن.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/play/lead', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          resultToken,
          phone,
          name,
          consents: { report, consult, marketing },
          consentText: [
            report ? 'ارسال لینک گزارش' : null,
            consult ? 'تماس مشاوره' : null,
            marketing ? 'پیام تبلیغاتی' : null,
          ].filter(Boolean).join(' · '),
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'ثبت نشد.'); return; }
      setDone(data.masked || phone);
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p className="pl-msg pl-msg--ok">
        ثبت شد — {done}. هر کدام از گزینه‌هایی که انتخاب کردی، جدا انجام می‌شود.
      </p>
    );
  }

  return (
    <form className="pl-form" onSubmit={submit}>
      <div className="pl-field">
        <label htmlFor="play-phone">شمارهٔ موبایل</label>
        <input
          id="play-phone"
          className="pl-input"
          inputMode="tel"
          autoComplete="tel"
          placeholder="۰۹۱۲…"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </div>
      <div className="pl-field">
        <label htmlFor="play-name">نام (اختیاری)</label>
        <input
          id="play-name"
          className="pl-input"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <label className="pl-check">
        <input type="checkbox" checked={report} onChange={(e) => setReport(e.target.checked)} />
        <span>لینک گزارش را برایم پیامک کن</span>
      </label>
      <label className="pl-check">
        <input type="checkbox" checked={consult} onChange={(e) => setConsult(e.target.checked)} />
        <span>دربارهٔ دوره‌ها با من تماس بگیرید</span>
      </label>
      <label className="pl-check">
        <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
        <span>پیام‌های تبلیغاتی برداشت را دریافت کنم</span>
      </label>

      {error ? <p className="pl-msg pl-msg--err">{error}</p> : null}

      <button type="submit" className="pl-cta" disabled={busy}>
        {busy ? 'در حال ثبت…' : 'ثبت'}
      </button>
      <p className="pl-under">شماره فقط برای همین موارد استفاده می‌شود؛ هیچ‌کدام پیش‌فرض انتخاب نشده است.</p>
    </form>
  );
}
