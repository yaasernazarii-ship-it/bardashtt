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

// پیامک لینک پرداخت شهریه با انتخاب هنرجو: مدیر خودش هنرجویان را از فهرست کاملِ
// هنرجویان فعال (با جست‌وجو) تیک می‌زند — یک نفر یا چند نفر — برای هرکدام یکی از
// فاکتورهای در انتظارش را برمی‌دارد یا فاکتور جدیدِ شهریه می‌سازد و لینک
// /dashboard/pay/<id> با متن «پیامک فاکتور پرداخت‌نشده» برایش پیامک می‌شود.
function TuitionSmsPanel({ overview, onSent }) {
  const [q, setQ] = useState('');
  const [students, setStudents] = useState([]);
  const [searching, setSearching] = useState(true);
  const [picked, setPicked] = useState({}); // id -> { id, name, phone, courseTitle }
  const [step, setStep] = useState('pick'); // pick | compose
  const [contexts, setContexts] = useState([]);
  const [skipped, setSkipped] = useState([]);
  const [loadingCtx, setLoadingCtx] = useState(false);
  const [choice, setChoice] = useState({}); // userId -> paymentId | 'new'
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  // جست‌وجوی هنرجویان در مرحلهٔ انتخاب؛ با تأخیر کوتاه تا هر حرف درخواست نرود.
  useEffect(() => {
    if (step !== 'pick') return undefined;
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
  }, [q, step]);

  const pickedList = Object.values(picked);
  const pickedCount = pickedList.length;
  const allInViewPicked = students.length > 0 && students.every((s) => !!picked[s.id]);

  function togglePick(s) {
    setPicked((prev) => {
      const next = { ...prev };
      if (next[s.id]) delete next[s.id];
      else next[s.id] = { id: s.id, name: s.name, phone: s.phone, courseTitle: s.courseTitle || '' };
      return next;
    });
  }

  function toggleAllInView() {
    setPicked((prev) => {
      const next = { ...prev };
      if (allInViewPicked) {
        for (const s of students) delete next[s.id];
      } else {
        for (const s of students) next[s.id] = { id: s.id, name: s.name, phone: s.phone, courseTitle: s.courseTitle || '' };
      }
      return next;
    });
  }

  async function fetchContexts(ids) {
    const res = await fetch(`/api/admin/sms/tuition?userIds=${encodeURIComponent(ids.join(','))}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'اطلاعات هنرجویان دریافت نشد.');
    return data;
  }

  async function goCompose() {
    const ids = Object.keys(picked);
    if (!ids.length) { setError('حداقل یک هنرجو را انتخاب کنید.'); return; }
    setError(''); setResult(null); setLoadingCtx(true);
    try {
      const data = await fetchContexts(ids);
      const list = data.students || [];
      setContexts(list);
      setSkipped(data.skipped || []);
      const nextChoice = {};
      for (const c of list) nextChoice[c.student.id] = c.payments.length ? c.payments[0].id : 'new';
      setChoice(nextChoice);
      setNewTitle(data.defaultTitle || 'شهریه');
      setNewAmount('');
      setStep('compose');
    } catch (err) {
      setError(err?.message || 'ارتباط با سرور برقرار نشد.');
    } finally {
      setLoadingCtx(false);
    }
  }

  // بعد از ارسال، فاکتورهای در انتظار هر هنرجو را تازه می‌کنیم.
  async function refreshContexts() {
    const ids = contexts.map((c) => c.student.id);
    if (!ids.length) return;
    try {
      const data = await fetchContexts(ids);
      const list = data.students || [];
      setContexts(list);
      setSkipped(data.skipped || []);
      setChoice((prev) => {
        const next = {};
        for (const c of list) {
          const id = c.student.id;
          const old = prev[id];
          next[id] = c.payments.some((p) => p.id === old)
            ? old
            : c.payments.length ? c.payments[0].id : 'new';
        }
        return next;
      });
    } catch {
      // خطای تازه‌سازی مهم نیست؛ فهرست قبلی می‌ماند.
    }
  }

  function paymentFor(c) {
    const ch = choice[c.student.id];
    if (ch && ch !== 'new') return c.payments.find((p) => p.id === ch) || null;
    return null;
  }

  const makingNew = (c) => choice[c.student.id] === 'new';
  const anyNew = contexts.some(makingNew);
  const newCount = contexts.filter(makingNew).length;
  const newAmountNum = parseInt(newAmount, 10) || 0;
  const newReady = newTitle.trim() && newAmountNum >= 1000;

  const previews = contexts.map((c) => {
    if (makingNew(c)) {
      if (!newReady) return { key: c.student.id, name: c.student.name, text: '' };
      return {
        key: c.student.id,
        name: c.student.name,
        text: paymentLinkSmsText(c.template, {
          name: c.student.name,
          title: newTitle.trim(),
          amount: newAmountNum,
          link: `${c.site || ''}/dashboard/pay/…`,
        }),
      };
    }
    const p = paymentFor(c);
    if (!p) return { key: c.student.id, name: c.student.name, text: '' };
    return {
      key: c.student.id,
      name: c.student.name,
      text: paymentLinkSmsText(c.template, {
        name: c.student.name,
        title: p.title,
        amount: p.amount,
        link: `${c.site || ''}/dashboard/pay/${p.id}`,
      }),
    };
  });
  const allReady = contexts.length > 0 && previews.every((p) => p.text);

  async function send() {
    if (busy || !contexts.length) return;
    if (anyNew && !newReady) {
      setError('برای فاکتور جدید، بابت پرداخت و مبلغ (حداقل ۱۰۰۰ تومان) را کامل کنید.');
      return;
    }
    if (!allReady) {
      setError('برای همهٔ هنرجویانِ انتخاب‌شده فاکتور یا فاکتور جدید مشخص کنید.');
      return;
    }

    let confirmMessage;
    if (contexts.length === 1) {
      const c = contexts[0];
      const p = paymentFor(c);
      confirmMessage = p
        ? `پیامک لینک پرداخت «${p.title}» به مبلغ ${faMoney(p.amount)} تومان برای ${c.student.name} ارسال شود؟`
        : `فاکتور «${newTitle.trim()}» به مبلغ ${faMoney(newAmountNum)} تومان برای ${c.student.name} ساخته و لینک پرداختش پیامک شود؟`;
    } else {
      const invoiceCount = contexts.length - newCount;
      confirmMessage = `پیامک لینک پرداخت برای ${faMoney(contexts.length)} هنرجوی انتخاب‌شده ارسال شود؟` +
        (invoiceCount ? ` (${faMoney(invoiceCount)} فاکتور در انتظار)` : '') +
        (newCount ? ` (برای ${faMoney(newCount)} نفر فاکتور جدید ${faMoney(newAmountNum)} تومانی ساخته می‌شود)` : '');
    }
    if (!window.confirm(confirmMessage)) return;

    const items = contexts.map((c) => {
      const p = paymentFor(c);
      return p
        ? { userId: c.student.id, paymentId: p.id }
        : { userId: c.student.id, title: newTitle.trim(), amount: newAmount };
    });

    setBusy(true); setError(''); setResult(null);
    try {
      const res = await fetch('/api/admin/sms/tuition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || 'ارسال ناموفق بود.');
        return;
      }
      setResult(data);
      refreshContexts();
      onSent?.();
    } catch {
      setError('ارتباط با سرور برقرار نشد.');
    } finally {
      setBusy(false);
    }
  }

  if (step === 'pick') {
    return (
      <div>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {!overview?.configured ? <p className="form-error">خط پیامک پیکربندی نشده است.</p> : null}
        <p className="fb-help" style={{ marginBottom: 8 }}>
          هنرجوی فعال با شمارهٔ معتبر را تیک بزنید — می‌توانید یک نفر یا چند نفر را با هم انتخاب کنید.
        </p>
        <input
          className="form-input"
          style={{ display: 'block', width: '100%', marginBottom: 8 }}
          placeholder="جست‌وجوی نام، نام کاربری یا موبایل هنرجو…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
          <p className="fb-help" style={{ margin: 0, flex: 1 }}>
            {searching
              ? 'در حال جست‌وجو…'
              : q.trim()
                ? `${faMoney(students.length)} هنرجو پیدا شد`
                : `${faMoney(students.length)} هنرجوی فعال`}
            {' · '}
            <strong>{faMoney(pickedCount)}</strong> نفر انتخاب شده
          </p>
          {students.length > 0 ? (
            <button type="button" className="btn btn--sm btn--ghost" onClick={toggleAllInView}>
              {allInViewPicked ? 'برداشتن تیک همهٔ نتایج' : 'تیک همهٔ نتایج'}
            </button>
          ) : null}
        </div>
        {students.length > 0 ? (
          <div
            className="pay-picker__list"
            style={{ border: '1px solid var(--border)', borderRadius: 10, maxHeight: 340, overflowY: 'auto' }}
          >
            {students.map((s) => (
              <label
                key={s.id}
                className="pay-picker__row"
                style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', cursor: 'pointer' }}
              >
                <input type="checkbox" checked={!!picked[s.id]} onChange={() => togglePick(s)} />
                <span className="pay-picker__name">{s.name}</span>
                {s.username ? <span className="pay-picker__meta"> · {s.username}</span> : null}
                <span className="pay-picker__meta" dir="ltr">{s.phone}</span>
                {s.courseTitle ? <span className="pay-picker__course">دورهٔ {s.courseTitle}</span> : null}
                {s.pendingCount ? (
                  <span className="tag tag--gold" style={{ fontSize: '.7rem' }}>
                    {faMoney(s.pendingCount)} فاکتور در انتظار
                  </span>
                ) : null}
              </label>
            ))}
          </div>
        ) : (!searching ? <p className="pay-picker__empty">هنرجویی با این مشخصات پیدا نشد.</p> : null)}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!pickedCount || loadingCtx || !overview?.configured}
            onClick={goCompose}
          >
            {loadingCtx ? 'در حال دریافت فاکتورها…' : `ادامه — انتخاب فاکتور (${faMoney(pickedCount)})`}
          </button>
          {pickedCount ? (
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => setPicked({})}>
              پاک کردن انتخاب‌ها
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <strong>{faMoney(contexts.length)} هنرجو انتخاب شده</strong>
        </div>
        <button
          type="button"
          className="btn btn--sm btn--ghost"
          onClick={() => { setStep('pick'); setResult(null); setError(''); }}
        >
          تغییر هنرجویان
        </button>
      </div>

      {skipped.length > 0 ? (
        <p className="form-error">
          {faMoney(skipped.length)} هنرجوی انتخاب‌شده کنار گذاشته شد (غیرفعال یا بدون شمارهٔ معتبر).
        </p>
      ) : null}

      {contexts.map((c) => (
        <div
          key={c.student.id}
          style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', marginBottom: 10 }}
        >
          <div style={{ marginBottom: 8 }}>
            <strong>{c.student.name}</strong>
            <span className="pay-picker__meta" dir="ltr"> · {c.student.phone}</span>
            {c.student.courseTitle ? <span className="pay-picker__meta"> · دورهٔ {c.student.courseTitle}</span> : null}
          </div>

          {c.payments.length > 0 ? (
            c.payments.map((p) => (
              <label
                key={p.id}
                className="pay-toggle"
                style={choice[c.student.id] === p.id ? { borderColor: 'var(--gold)' } : undefined}
              >
                <input
                  type="radio"
                  name={`tuition-invoice-${c.student.id}`}
                  checked={choice[c.student.id] === p.id}
                  onChange={() => setChoice((prev) => ({ ...prev, [c.student.id]: p.id }))}
                />
                <span>
                  <strong>{p.title}</strong> — {faMoney(p.amount)} تومان
                  <span className="pay-picker__meta"> · {faDate(p.createdAt)}</span>
                </span>
              </label>
            ))
          ) : (
            <p className="fb-help" style={{ marginBottom: 8 }}>
              فاکتور در انتظار پرداختی ندارد؛ با گزینهٔ «فاکتور جدید» برایش فاکتور بسازید.
            </p>
          )}

          <label
            className="pay-toggle"
            style={choice[c.student.id] === 'new' ? { borderColor: 'var(--gold)' } : undefined}
          >
            <input
              type="radio"
              name={`tuition-invoice-${c.student.id}`}
              checked={choice[c.student.id] === 'new'}
              onChange={() => setChoice((prev) => ({ ...prev, [c.student.id]: 'new' }))}
            />
            <span><strong>فاکتور جدید (شهریه)</strong> — فاکتور ساخته می‌شود و لینک پرداختش پیامک می‌شود.</span>
          </label>
        </div>
      ))}

      {anyNew ? (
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
          <p className="fb-help" style={{ margin: 0 }}>
            برای هر هنرجویی که «فاکتور جدید» را برداشته، یک فاکتور با همین بابت و مبلغ ساخته می‌شود.
          </p>
        </div>
      ) : null}

      <p className="fb-help" style={{ marginBottom: 6 }}>
        پیش‌نمایش پیامک‌ها (متن از «پیامک فاکتور پرداخت‌نشده» خوانده می‌شود و پایین همین صفحه قابل ویرایش است):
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
          maxHeight: 240,
          overflowY: 'auto',
        }}
      >
        {previews.some((p) => p.text)
          ? previews.map((p) => (p.text ? `— ${p.name}\n${p.text}` : `— ${p.name}\n(فاکتور یا بابت و مبلغ را کامل کنید)`)).join('\n\n')
          : 'برای دیدن پیش‌نمایش، فاکتور یا بابت و مبلغ را کامل کنید.'}
      </pre>
      {anyNew ? <p className="fb-help" style={{ marginBottom: 10 }}>لینک فاکتور جدید پس از ثبت ساخته می‌شود.</p> : null}

      {!contexts[0]?.configured ? <p className="form-error">خط پیامک پیکربندی نشده است.</p> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {result ? (
        <div className={`alert ${result.failed ? 'alert--error' : 'alert--success'}`} style={{ marginBottom: 12 }}>
          برای {faMoney(result.count)} هنرجو: {faMoney(result.sent)} پیامک ارسال شد
          {result.failed ? ` · ${faMoney(result.failed)} ناموفق` : ''}
          {result.created ? ` · ${faMoney(result.created)} فاکتور جدید ساخته شد` : ''}.
          {result.failed ? (
            <ul style={{ margin: '6px 0 0', paddingInlineStart: 18 }}>
              {(result.results || []).filter((r) => !r.delivered).map((r) => (
                <li key={`${r.userId}-${r.paymentId}`}>{r.studentName}: {r.error || 'ناموفق'}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        className="btn btn--primary"
        disabled={busy || !allReady || !contexts[0]?.configured}
        onClick={send}
      >
        {busy ? 'در حال ارسال…' : `ارسال پیامک لینک پرداخت (${faMoney(contexts.length)})`}
      </button>
      {anyNew ? (
        <span className="fb-help" style={{ marginInlineStart: 8 }}>
          برای {faMoney(newCount)} نفر فاکتور جدید ساخته می‌شود.
        </span>
      ) : null}
      <p className="fb-help" style={{ marginTop: 8 }}>
        هر پیامک حدود {overview?.creditPerSms ?? 3} اعتبار · گیرنده: {faMoney(contexts.length)} هنرجوی انتخاب‌شده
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
