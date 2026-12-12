'use client';

import { memo, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

// بخش «پیامک‌ها»: یک‌جا اعتبار و خط، متن همهٔ پیامک‌های خودکار، ارسال سریع و تاریخچه.
// نکتهٔ کارایی: هر کارتِ متن، state محلی خودش را دارد و memo شده است؛ تایپ در یک کادر
// فقط همان کارت را دوباره رندر می‌کند، نه کل صفحه و جدول تاریخچه را.
const SMS_GROUP_IDS = ['formSms', 'formReminderSms', 'purchaseSms', 'bookOrderReminderSms', 'resumeInviteSms'];

const GROUP_HINTS = {
  formSms: 'پس از پر کردن فرم سایت برای خودِ پاسخ‌دهنده می‌رود.',
  formReminderSms: 'اگر کسی فرم پرداخت‌دار را ثبت کند و پول ندهد، یک‌بار یادآوری می‌شود.',
  purchaseSms: 'پس از خرید کتاب یا دوره و برای فاکتور پرداخت‌نشده.',
  bookOrderReminderSms: 'اگر سفارش کتاب نیمه‌کاره بماند.',
  resumeInviteSms: 'برای هنرجویانی که حساب دارند ولی رزومه نساخته‌اند.',
};

function faDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('fa-IR', {
    month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

const KIND_LABEL = { manual: 'دستی', group: 'گروهی', resume_invite: 'دعوت رزومه', form_reminder: 'یادآوری فرم' };

// یک کارت متن پیامک. state محلی دارد تا تایپ، والد را دوباره رندر نکند.
const SmsTextCard = memo(function SmsTextCard({ group, onSaved, onError }) {
  const enabledField = group.fields.find((f) => f.key.endsWith('.enabled'));
  const editable = group.fields.filter((f) => f !== enabledField);

  const [values, setValues] = useState(() => {
    const v = {};
    for (const f of group.fields) v[f.key] = f.value;
    return v;
  });
  const [saved, setSaved] = useState(() => {
    const v = {};
    for (const f of group.fields) v[f.key] = f.value;
    return v;
  });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const isOn = enabledField ? String(values[enabledField.key] || '').trim() !== 'خاموش' : true;
  const dirty = group.fields.filter((f) => values[f.key] !== saved[f.key]).length;

  function set(key, value) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setDone(false);
  }

  async function save() {
    const updates = {};
    for (const f of group.fields) {
      if (values[f.key] !== saved[f.key]) updates[f.key] = values[f.key];
    }
    if (!Object.keys(updates).length) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.error || 'ذخیره ناموفق بود.');
        return;
      }
      setSaved((prev) => ({ ...prev, ...updates }));
      setDone(true);
      onSaved?.(group.id);
    } catch {
      onError('ارتباط با سرور برقرار نشد.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form-shell" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
        <h3 className="heading" style={{ fontSize: '1rem', margin: 0, flex: 1 }}>{group.title}</h3>
        {enabledField ? (
          <label className="fb-check" style={{ margin: 0 }}>
            <input
              type="checkbox"
              checked={isOn}
              onChange={(e) => set(enabledField.key, e.target.checked ? 'روشن' : 'خاموش')}
            />
            <span>{isOn ? 'روشن' : 'خاموش'}</span>
          </label>
        ) : null}
      </div>
      {GROUP_HINTS[group.id] ? <p className="fb-help">{GROUP_HINTS[group.id]}</p> : null}

      {editable.map((f) => (
        <label className="fb-field" key={f.key} style={{ display: 'block', marginBottom: 10 }}>
          <span>{f.label}</span>
          {f.type === 'textarea' ? (
            <textarea
              className="form-input"
              rows={4}
              style={{ display: 'block', width: '100%' }}
              value={values[f.key] ?? ''}
              onChange={(e) => set(f.key, e.target.value)}
              disabled={!isOn}
            />
          ) : (
            <input
              className="form-input"
              style={{ display: 'block', width: '100%' }}
              value={values[f.key] ?? ''}
              onChange={(e) => set(f.key, e.target.value)}
              disabled={!isOn}
            />
          )}
        </label>
      ))}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" className="btn btn--primary btn--sm" disabled={!dirty || busy} onClick={save}>
          {busy ? 'در حال ذخیره…' : 'ذخیره'}
        </button>
        {dirty ? <span className="tag tag--gold" style={{ fontSize: '.72rem' }}>{dirty} تغییر ذخیره‌نشده</span> : null}
        {done && !dirty ? <span style={{ fontSize: '.78rem', color: '#1c7a44' }}>ذخیره شد ✓</span> : null}
      </div>
    </div>
  );
});

export default function AdminSms() {
  const [overview, setOverview] = useState(null);
  const [recent, setRecent] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loadingSms, setLoadingSms] = useState(true);
  const [loadingTexts, setLoadingTexts] = useState(true);
  const [error, setError] = useState('');

  // ارسال
  const [mode, setMode] = useState('one'); // one | students
  const [phone, setPhone] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [sendError, setSendError] = useState('');

  const loadSms = useCallback(async () => {
    const res = await fetch('/api/admin/sms', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'دریافت وضعیت پیامک ناموفق بود.');
    } else {
      setOverview(data.overview);
      setRecent(data.recent || []);
    }
    setLoadingSms(false);
  }, []);

  const loadTexts = useCallback(async () => {
    const res = await fetch(`/api/admin/content?groups=${SMS_GROUP_IDS.join(',')}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (data.ok) setGroups(data.groups || []);
    setLoadingTexts(false);
  }, []);

  useEffect(() => {
    // دو درخواست موازی؛ بخش بالایی به متن‌ها منتظر نمی‌ماند.
    loadSms();
    loadTexts();
  }, [loadSms, loadTexts]);

  const charCount = text.length;
  const estimatedParts = Math.max(1, Math.ceil(charCount / 70));
  const recipients = mode === 'students' ? overview?.studentsWithPhone ?? 0 : phone.trim() ? 1 : 0;

  async function send() {
    setSendError('');
    setResult(null);
    if (!text.trim()) {
      setSendError('متن پیامک را بنویسید.');
      return;
    }
    if (mode === 'one' && !phone.trim()) {
      setSendError('شمارهٔ گیرنده را وارد کنید.');
      return;
    }
    const confirmMessage = mode === 'students'
      ? `این پیامک برای ${recipients.toLocaleString('fa-IR')} هنرجوی فعال ارسال می‌شود. مطمئنید؟`
      : `پیامک برای شمارهٔ ${phone} ارسال شود؟`;
    if (!window.confirm(confirmMessage)) return;

    setBusy(true);
    const res = await fetch('/api/admin/sms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        mode === 'students'
          ? { audience: 'students', confirm: 'send-all', text }
          : { phone, text }
      ),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setSendError(data.error || 'ارسال ناموفق بود.');
      return;
    }
    setResult(data);
    setText('');
    loadSms();
  }

  if (loadingSms) return <p>در حال بارگذاری…</p>;
  if (!overview) return <p className="form-error">{error || 'اطلاعات پیامک در دسترس نیست.'}</p>;

  return (
    <div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      <div className="dash-stats" style={{ marginBottom: 18 }}>
        <div className="dash-stat">
          <div className="dash-stat__head"><span className="dash-stat__label">اعتبار باقی‌مانده</span></div>
          <div className="dash-stat__value">
            {overview.credit == null ? '—' : overview.credit.toLocaleString('fa-IR')}
          </div>
          <p className="dash-stat__hint">
            {overview.estimatedMessages == null
              ? 'دریافت اعتبار ممکن نشد'
              : `حدود ${overview.estimatedMessages.toLocaleString('fa-IR')} پیامک`}
          </p>
        </div>
        <div className="dash-stat">
          <div className="dash-stat__head"><span className="dash-stat__label">خط ارسال</span></div>
          <div className="dash-stat__value" dir="ltr" style={{ fontSize: '1.1rem' }}>{overview.lineNumber || '—'}</div>
          <p className="dash-stat__hint">{overview.configured ? 'فعال' : 'پیکربندی نشده'}</p>
        </div>
        <div className="dash-stat">
          <div className="dash-stat__head"><span className="dash-stat__label">در صف ارسال</span></div>
          <div className="dash-stat__value">{(overview.queue.pending + overview.queue.sending).toLocaleString('fa-IR')}</div>
          <p className="dash-stat__hint">ناموفق: {overview.queue.failed.toLocaleString('fa-IR')}</p>
        </div>
        <div className="dash-stat">
          <div className="dash-stat__head"><span className="dash-stat__label">هنرجوی قابل پیامک</span></div>
          <div className="dash-stat__value">{overview.studentsWithPhone.toLocaleString('fa-IR')}</div>
          <p className="dash-stat__hint">از {overview.students.toLocaleString('fa-IR')} هنرجوی فعال</p>
        </div>
      </div>

      <div className="form-shell" style={{ marginBottom: 16 }}>
        <h2 className="heading" style={{ fontSize: '1.1rem', marginTop: 0 }}>ارسال پیامک</h2>
        <p className="fb-help" style={{ marginBottom: 10 }}>
          برای دعوت دسته‌ای هنرجویان به ساخت رزومه، از{' '}
          <Link href="/dashboard/admin/resume-invite">صفحهٔ «دعوت به ساخت رزومه»</Link> استفاده کنید.
        </p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <button
            type="button"
            className={`btn btn--sm ${mode === 'one' ? 'btn--primary' : 'btn--ghost'}`}
            onClick={() => { setMode('one'); setResult(null); }}
          >
            به یک شماره
          </button>
          <button
            type="button"
            className={`btn btn--sm ${mode === 'students' ? 'btn--primary' : 'btn--ghost'}`}
            onClick={() => { setMode('students'); setResult(null); }}
          >
            به همهٔ هنرجویان ({overview.studentsWithPhone.toLocaleString('fa-IR')})
          </button>
        </div>

        {mode === 'one' ? (
          <input
            className="form-input"
            style={{ display: 'block', width: '100%', marginBottom: 10 }}
            placeholder="شمارهٔ موبایل گیرنده — مثال: ۰۹۱۲۳۴۵۶۷۸۹"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            dir="ltr"
          />
        ) : (
          <p className="fb-help" style={{ marginBottom: 10 }}>
            پیامک برای همهٔ هنرجویانِ فعالی که شمارهٔ معتبر دارند ارسال می‌شود. کسانی که حساب غیرفعال دارند پیامک نمی‌گیرند.
          </p>
        )}

        <textarea
          className="form-input"
          rows={4}
          style={{ display: 'block', width: '100%' }}
          placeholder="متن پیامک…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
        />
        <p className="fb-help" style={{ marginTop: 6 }}>
          {charCount.toLocaleString('fa-IR')} کاراکتر · حدود {estimatedParts.toLocaleString('fa-IR')} بخش پیامکی
          {mode === 'students' ? ` · گیرنده: ${recipients.toLocaleString('fa-IR')} نفر` : ''}
          {' '}· هر پیامک حدود {overview.creditPerSms} اعتبار
        </p>

        {sendError ? <p className="form-error" role="alert">{sendError}</p> : null}

        <button type="button" className="btn btn--primary" disabled={busy} onClick={send}>
          {busy ? 'در حال ارسال…' : 'ارسال پیامک'}
        </button>

        {result ? (
          <p style={{ marginTop: 12 }}>
            ارسال شد: <strong>{result.sent.toLocaleString('fa-IR')}</strong>
            {result.failed ? <> · ناموفق: <strong>{result.failed.toLocaleString('fa-IR')}</strong></> : null}
          </p>
        ) : null}
      </div>

      <h2 className="heading" style={{ fontSize: '1.15rem' }}>متن پیامک‌های خودکار</h2>
      <p className="fb-help" style={{ marginBottom: 12 }}>
        هر بخش را می‌توانید همین‌جا روشن/خاموش کنید و متنش را عوض کنید. تغییر بلافاصله روی پیامک‌های بعدی اعمال می‌شود.
      </p>

      {loadingTexts ? (
        <p>در حال بارگذاری متن‌ها…</p>
      ) : (
        groups.map((group) => (
          <SmsTextCard key={group.id} group={group} onError={setError} />
        ))
      )}

      <p className="fb-help" style={{ marginBottom: 20 }}>
        متن‌ها همان متن‌های «متن‌های سایت» هستند؛{' '}
        <Link href="/dashboard/admin/content">نسخهٔ کامل با همهٔ بخش‌های سایت</Link>.
      </p>

      <h2 className="heading" style={{ fontSize: '1.15rem' }}>آخرین پیامک‌های ارسالی از پنل</h2>
      {recent.length === 0 ? (
        <p>هنوز پیامکی از این صفحه ارسال نشده است.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="admin-table">
            <thead>
              <tr><th>زمان</th><th>گیرنده</th><th>نوع</th><th>وضعیت</th><th>متن</th><th>فرستنده</th></tr>
            </thead>
            <tbody>
              {recent.map((row) => (
                <tr key={row.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{faDate(row.createdAt)}</td>
                  <td dir="ltr">{row.phone}</td>
                  <td>{KIND_LABEL[row.kind] || row.kind}</td>
                  <td>
                    {row.status === 'sent'
                      ? <span className="fb-pay fb-pay--paid">ارسال شد</span>
                      : <span className="fb-pay fb-pay--failed" title={row.error || ''}>ناموفق</span>}
                  </td>
                  <td style={{ maxWidth: 380 }}>{row.body}</td>
                  <td>{row.actorName || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
