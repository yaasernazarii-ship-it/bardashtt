'use client';

import { memo, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { paymentLinkSmsText } from '@/lib/smsText';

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

const KIND_LABEL = { manual: 'دستی', group: 'گروهی', resume_invite: 'دعوت رزومه', form_reminder: 'یادآوری فرم', tuition_link: 'لینک شهریه' };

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

const faMoney = (n) => Number(n || 0).toLocaleString('fa-IR');

// پیامک لینک پرداخت شهریه با انتخاب هنرجو: هنرجو را جست‌وجو و انتخاب می‌کنید،
// یکی از فاکتورهای در انتظارش را برمی‌دارید (یا فاکتور جدیدِ شهریه می‌سازید) و
// لینک /dashboard/pay/<id> با متن «پیامک فاکتور پرداخت‌نشده» برایش پیامک می‌شود.
function TuitionSmsPanel({ overview, onSent }) {
  const [q, setQ] = useState('');
  const [students, setStudents] = useState([]);
  const [searching, setSearching] = useState(true);
  const [student, setStudent] = useState(null);
  const [loadingStudent, setLoadingStudent] = useState(false);
  const [choice, setChoice] = useState(''); // شناسهٔ فاکتور در انتظار یا 'new'
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  // جست‌وجوی هنرجو تا وقتی هنرجویی انتخاب نشده؛ با تأخیر کوتاه تا هر حرف درخواست نرود.
  useEffect(() => {
    if (student) return undefined;
    let alive = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/sms/tuition?q=${encodeURIComponent(q.trim())}`, { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!alive) return;
        if (res.ok) setStudents(data.students || []);
        else setError(data.error || 'جست‌وجوی هنرجو ناموفق بود.');
      } catch {
        if (alive) setError('ارتباط با سرور برقرار نشد.');
      } finally {
        if (alive) setSearching(false);
      }
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [q, student]);

  async function fetchStudentContext(id) {
    try {
      const res = await fetch(`/api/admin/sms/tuition?userId=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) { setError(data.error || 'اطلاعات هنرجو دریافت نشد.'); return null; }
      return data;
    } catch {
      setError('ارتباط با سرور برقرار نشد.');
      return null;
    }
  }

  async function pick(id) {
    setError(''); setResult(null);
    setLoadingStudent(true);
    const data = await fetchStudentContext(id);
    setLoadingStudent(false);
    if (!data) return;
    setStudent(data);
    setNewTitle(data.defaultTitle || '');
    setNewAmount('');
    setChoice(data.payments.length ? data.payments[0].id : 'new');
  }

  async function refreshStudent(paymentId) {
    if (!student) return;
    const data = await fetchStudentContext(student.student.id);
    if (!data) return;
    setStudent(data);
    setChoice(
      data.payments.some((p) => p.id === paymentId)
        ? paymentId
        : data.payments.length ? data.payments[0].id : 'new'
    );
  }

  const selected = student && choice !== 'new' ? student.payments.find((p) => p.id === choice) || null : null;
  const makingNew = choice === 'new';
  const previewTitle = selected ? selected.title : newTitle.trim();
  const previewAmount = selected ? selected.amount : (parseInt(newAmount, 10) || 0);
  const previewReady = !!selected || (makingNew && previewTitle && previewAmount >= 1000);
  const previewLink = `${student?.site || ''}/dashboard/pay/${selected ? selected.id : '…'}`;
  const preview = student && previewReady
    ? paymentLinkSmsText(student.template, {
      name: student.student.name,
      title: previewTitle,
      amount: previewAmount,
      link: previewLink,
    })
    : '';

  async function send() {
    if (!student || busy) return;
    if (makingNew) {
      if (!newTitle.trim()) { setError('بابت پرداخت را بنویسید.'); return; }
      if (!(previewAmount >= 1000)) { setError('مبلغ را درست وارد کنید (به تومان).'); return; }
    }
    const amountLabel = faMoney(previewAmount);
    const confirmMessage = selected
      ? `پیامک لینک پرداخت «${selected.title}» به مبلغ ${amountLabel} تومان برای ${student.student.name} ارسال شود؟`
      : `فاکتور «${newTitle.trim()}» به مبلغ ${amountLabel} تومان برای ${student.student.name} ساخته و لینک پرداختش پیامک شود؟`;
    if (!window.confirm(confirmMessage)) return;

    setBusy(true); setError(''); setResult(null);
    try {
      const res = await fetch('/api/admin/sms/tuition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          selected
            ? { userId: student.student.id, paymentId: selected.id }
            : { userId: student.student.id, title: newTitle.trim(), amount: newAmount }
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(`${data.error || 'ارسال ناموفق بود.'}${data.created ? ' (فاکتور ساخته شد ولی پیامک نرفت)' : ''}`);
        if (data.created) refreshStudent(data.paymentId);
        return;
      }
      setResult(data);
      refreshStudent(data.paymentId);
      onSent?.();
    } catch {
      setError('ارتباط با سرور برقرار نشد.');
    } finally {
      setBusy(false);
    }
  }

  if (!student) {
    return (
      <div>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {!overview?.configured ? <p className="form-error">خط پیامک پیکربندی نشده است.</p> : null}
        <input
          className="form-input"
          style={{ display: 'block', width: '100%', marginBottom: 8 }}
          placeholder="جست‌وجوی نام، نام کاربری یا موبایل هنرجو…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <p className="fb-help" style={{ marginBottom: 8 }}>
          {searching
            ? 'در حال جست‌وجو…'
            : q.trim()
              ? `${faMoney(students.length)} هنرجو پیدا شد — برای انتخاب کلیک کنید.`
              : `${faMoney(students.length)} هنرجو — برای انتخاب کلیک کنید یا نام/موبایل را بنویسید.`}
        </p>
        {students.length > 0 ? (
          <div className="pay-picker__list" style={{ border: '1px solid var(--border)', borderRadius: 10 }}>
            {students.map((s) => (
              <button
                key={s.id}
                type="button"
                className="pay-picker__row"
                style={{ width: '100%', border: 0, background: 'transparent', font: 'inherit', textAlign: 'start' }}
                disabled={loadingStudent}
                onClick={() => pick(s.id)}
              >
                <span className="pay-picker__name">{s.name}</span>
                {s.username ? <span className="pay-picker__meta"> · {s.username}</span> : null}
                <span className="pay-picker__meta" dir="ltr">{s.phone}</span>
                {s.courseTitle ? <span className="pay-picker__course">دورهٔ {s.courseTitle}</span> : null}
              </button>
            ))}
          </div>
        ) : (!searching ? <p className="pay-picker__empty">هنرجویی با این مشخصات پیدا نشد.</p> : null)}
        {loadingStudent ? <p className="fb-help">در حال دریافت اطلاعات هنرجو…</p> : null}
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <strong>{student.student.name}</strong>
          <span className="pay-picker__meta" dir="ltr"> · {student.student.phone}</span>
          {student.student.courseTitle ? <span className="pay-picker__meta"> · دورهٔ {student.student.courseTitle}</span> : null}
        </div>
        <button
          type="button"
          className="btn btn--sm btn--ghost"
          onClick={() => { setStudent(null); setResult(null); setError(''); setChoice(''); }}
        >
          تغییر هنرجو
        </button>
      </div>

      {student.payments.length > 0 ? (
        <>
          <p className="fb-help" style={{ marginBottom: 8 }}>فاکتورهای در انتظار پرداخت این هنرجو:</p>
          {student.payments.map((p) => (
            <label
              key={p.id}
              className="pay-toggle"
              style={choice === p.id ? { borderColor: 'var(--gold)' } : undefined}
            >
              <input type="radio" name="tuition-invoice" checked={choice === p.id} onChange={() => setChoice(p.id)} />
              <span>
                <strong>{p.title}</strong> — {faMoney(p.amount)} تومان
                <span className="pay-picker__meta"> · {faDate(p.createdAt)}</span>
              </span>
            </label>
          ))}
        </>
      ) : (
        <p className="fb-help" style={{ marginBottom: 8 }}>
          فاکتور در انتظار پرداختی برای این هنرجو نیست؛ فاکتور جدید بسازید تا لینک پرداختش پیامک شود.
        </p>
      )}

      <label
        className="pay-toggle"
        style={choice === 'new' ? { borderColor: 'var(--gold)' } : undefined}
      >
        <input type="radio" name="tuition-invoice" checked={choice === 'new'} onChange={() => setChoice('new')} />
        <span><strong>فاکتور جدید (شهریه)</strong> — فاکتور ساخته می‌شود و لینک پرداختش همین حالا پیامک می‌شود.</span>
      </label>

      {makingNew ? (
        <div className="cal-form-grid" style={{ marginBottom: 12 }}>
          <div className="form-group">
            <label className="form-label">بابت / دلیل پرداخت *</label>
            <input
              className="form-input"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="مثلاً شهریهٔ دورهٔ بازیگری"
            />
          </div>
          <div className="form-group">
            <label className="form-label">مبلغ (تومان) *</label>
            <input
              className="form-input"
              type="number"
              min={1000}
              step={1000}
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              placeholder="مثلاً ۵۰۰۰۰۰"
            />
          </div>
        </div>
      ) : null}

      <p className="fb-help" style={{ marginBottom: 6 }}>
        پیش‌نمایش پیامک (متن از «پیامک فاکتور پرداخت‌نشده» خوانده می‌شود و پایین همین صفحه قابل ویرایش است):
      </p>
      <pre
        style={{
          whiteSpace: 'pre-wrap',
          fontFamily: 'inherit',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 10,
          padding: '10px 12px',
          margin: '0 0 6px',
          fontSize: '.85rem',
        }}
      >
        {preview || 'برای دیدن پیش‌نمایش، بابت و مبلغ را کامل کنید.'}
      </pre>
      {makingNew && previewReady ? (
        <p className="fb-help" style={{ marginBottom: 10 }}>لینک واقعی پس از ثبت فاکتور ساخته می‌شود.</p>
      ) : null}

      {!student.configured ? <p className="form-error">خط پیامک پیکربندی نشده است.</p> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {result ? (
        <div className={`alert ${result.delivered ? 'alert--success' : 'alert--error'}`} style={{ marginBottom: 12 }}>
          {result.delivered
            ? `پیامک لینک پرداخت برای ${result.studentName} ارسال شد${result.created ? ` و فاکتور «${result.title}» ثبت شد.` : '.'}`
            : `${result.created ? `فاکتور «${result.title}» ثبت شد، ولی ` : ''}پیامک ارسال نشد. ${result.error || ''}`}
        </div>
      ) : null}

      <button
        type="button"
        className="btn btn--primary"
        disabled={busy || loadingStudent || !student.configured || !previewReady}
        onClick={send}
      >
        {busy ? 'در حال ارسال…' : makingNew ? 'ساخت فاکتور و ارسال پیامک' : 'ارسال پیامک لینک پرداخت'}
      </button>
      <p className="fb-help" style={{ marginTop: 8 }}>
        هر پیامک حدود {overview?.creditPerSms ?? 3} اعتبار · گیرنده: هنرجوی انتخاب‌شده
      </p>
    </div>
  );
}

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
            onClick={() => { setMode('students'); setResult(null); setSendError(''); }}
          >
            به همهٔ هنرجویان ({overview.studentsWithPhone.toLocaleString('fa-IR')})
          </button>
          <button
            type="button"
            className={`btn btn--sm ${mode === 'student' ? 'btn--primary' : 'btn--ghost'}`}
            onClick={() => { setMode('student'); setResult(null); setSendError(''); }}
          >
            به هنرجو — پیامک شهریه
          </button>
        </div>

        {mode === 'student' ? (
          <TuitionSmsPanel overview={overview} onSent={loadSms} />
        ) : (
          <>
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
          </>
        )}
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
