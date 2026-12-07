'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

// بخش «پیامک‌ها»: یک‌جا اعتبار و خط، متن همهٔ پیامک‌های خودکار، ارسال سریع و تاریخچه.
// متن‌ها همان کلیدهای «متن‌های سایت» هستند و از همین صفحه هم ذخیره می‌شوند.
const SMS_GROUPS = [
  { id: 'formSms', hint: 'پس از پر کردن فرم سایت برای خودِ پاسخ‌دهنده می‌رود.' },
  { id: 'formReminderSms', hint: 'اگر کسی فرم پرداخت‌دار را ثبت کند و پول ندهد، یک‌بار یادآوری می‌شود.' },
  { id: 'purchaseSms', hint: 'پس از خرید کتاب یا دوره و برای فاکتور پرداخت‌نشده.' },
  { id: 'bookOrderReminderSms', hint: 'اگر سفارش کتاب نیمه‌کاره بماند.' },
  { id: 'resumeInviteSms', hint: 'برای هنرجویانی که حساب دارند ولی رزومه نساخته‌اند.' },
];

function faDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('fa-IR', {
    month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

const KIND_LABEL = { manual: 'دستی', group: 'گروهی', resume_invite: 'دعوت رزومه', form_reminder: 'یادآوری فرم' };

export default function AdminSms() {
  const [overview, setOverview] = useState(null);
  const [recent, setRecent] = useState([]);
  const [groups, setGroups] = useState([]);
  const [values, setValues] = useState({});
  const [initial, setInitial] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingGroup, setSavingGroup] = useState('');
  const [savedGroup, setSavedGroup] = useState('');

  // ارسال
  const [mode, setMode] = useState('one'); // one | students
  const [phone, setPhone] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [sendError, setSendError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    const [smsRes, contentRes] = await Promise.all([
      fetch('/api/admin/sms', { cache: 'no-store' }),
      fetch('/api/admin/content', { cache: 'no-store' }),
    ]);
    const smsData = await smsRes.json().catch(() => ({}));
    const contentData = await contentRes.json().catch(() => ({}));

    if (!smsRes.ok) setError(smsData.error || 'دریافت وضعیت پیامک ناموفق بود.');
    else {
      setOverview(smsData.overview);
      setRecent(smsData.recent || []);
    }

    if (contentData.ok) {
      const picked = SMS_GROUPS
        .map((meta) => {
          const group = contentData.groups.find((g) => g.id === meta.id);
          return group ? { ...group, hint: meta.hint } : null;
        })
        .filter(Boolean);
      setGroups(picked);
      const v = {};
      for (const g of picked) for (const f of g.fields) v[f.key] = f.value;
      setValues(v);
      setInitial(v);
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const charCount = text.length;
  const estimatedParts = Math.max(1, Math.ceil(charCount / 70));
  const recipients = mode === 'students' ? overview?.studentsWithPhone ?? 0 : phone.trim() ? 1 : 0;

  function setValue(key, value) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setSavedGroup('');
  }

  function dirtyCount(group) {
    return group.fields.filter((f) => values[f.key] !== initial[f.key]).length;
  }

  async function saveGroup(group) {
    const updates = {};
    for (const f of group.fields) {
      if (values[f.key] !== initial[f.key]) updates[f.key] = values[f.key];
    }
    if (!Object.keys(updates).length) return;
    setSavingGroup(group.id);
    setError('');
    const res = await fetch('/api/admin/content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updates }),
    });
    const data = await res.json().catch(() => ({}));
    setSavingGroup('');
    if (!res.ok) {
      setError(data.error || 'ذخیره ناموفق بود.');
      return;
    }
    setInitial((prev) => ({ ...prev, ...updates }));
    setSavedGroup(group.id);
  }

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
    load();
  }

  const isEmpty = useMemo(() => !loading && !overview, [loading, overview]);

  if (loading) return <p>در حال بارگذاری…</p>;
  if (isEmpty) return <p className="form-error">{error || 'اطلاعات پیامک در دسترس نیست.'}</p>;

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

      {/* ارسال پیامک */}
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

      {/* متن پیامک‌های خودکار */}
      <h2 className="heading" style={{ fontSize: '1.15rem' }}>متن پیامک‌های خودکار</h2>
      <p className="fb-help" style={{ marginBottom: 12 }}>
        هر بخش را می‌توانید همین‌جا روشن/خاموش کنید و متنش را عوض کنید. تغییر بلافاصله روی پیامک‌های بعدی اعمال می‌شود.
      </p>

      {groups.map((group) => {
        const enabledField = group.fields.find((f) => f.key.endsWith('.enabled'));
        const isOn = enabledField ? String(values[enabledField.key] || '').trim() !== 'خاموش' : true;
        const dirty = dirtyCount(group);
        return (
          <div className="form-shell" key={group.id} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <h3 className="heading" style={{ fontSize: '1rem', margin: 0, flex: 1 }}>{group.title}</h3>
              {enabledField ? (
                <label className="fb-check" style={{ margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={isOn}
                    onChange={(e) => setValue(enabledField.key, e.target.checked ? 'روشن' : 'خاموش')}
                  />
                  <span>{isOn ? 'روشن' : 'خاموش'}</span>
                </label>
              ) : null}
            </div>
            {group.hint ? <p className="fb-help">{group.hint}</p> : null}

            {group.fields
              .filter((f) => f !== enabledField)
              .map((f) => (
                <label className="fb-field" key={f.key} style={{ display: 'block', marginBottom: 10 }}>
                  <span>{f.label}</span>
                  {f.type === 'textarea' ? (
                    <textarea
                      className="form-input"
                      rows={4}
                      style={{ display: 'block', width: '100%' }}
                      value={values[f.key] ?? ''}
                      onChange={(e) => setValue(f.key, e.target.value)}
                      disabled={!isOn}
                    />
                  ) : (
                    <input
                      className="form-input"
                      style={{ display: 'block', width: '100%' }}
                      value={values[f.key] ?? ''}
                      onChange={(e) => setValue(f.key, e.target.value)}
                      disabled={!isOn}
                    />
                  )}
                </label>
              ))}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                disabled={!dirty || savingGroup === group.id}
                onClick={() => saveGroup(group)}
              >
                {savingGroup === group.id ? 'در حال ذخیره…' : 'ذخیره'}
              </button>
              {dirty ? <span className="tag tag--gold" style={{ fontSize: '.72rem' }}>{dirty} تغییر ذخیره‌نشده</span> : null}
              {savedGroup === group.id ? <span style={{ fontSize: '.78rem', color: '#1c7a44' }}>ذخیره شد ✓</span> : null}
            </div>
          </div>
        );
      })}

      <p className="fb-help" style={{ marginBottom: 20 }}>
        متن‌ها همان متن‌های «متن‌های سایت» هستند؛{' '}
        <Link href="/dashboard/admin/content">نسخهٔ کامل با همهٔ بخش‌های سایت</Link>.
      </p>

      {/* تاریخچه */}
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
