'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Icon from './Icon';
import ShamsiDateField from './ShamsiDateField';
import {
  LETTER_KINDS,
  DOC_TYPES,
  PRIORITIES,
  CONFIDENTIALITIES,
  DELIVERY_METHODS,
  RECIPIENT_KINDS,
  SIGN_ROLES,
  WORKFLOW_ACTIONS,
  TEMPLATE_VARIABLES,
  formatShamsi,
  faDigits,
  splitTags,
  applyTemplateVars,
} from '@/lib/letters';

const EMPTY_RECIPIENT = { kind: 'to', target: 'user', id: '' };
const EMPTY_SIGNER = { userId: '', title: '', role: 'signer' };
const EMPTY_STEP = { title: '', action: 'review', target: 'user', id: '', comment: '' };

function normalizeRecipients(list) {
  if (!Array.isArray(list)) return [];
  return list.map((r) => ({
    kind: r.kind || 'to',
    target: r.userId ? 'user' : 'unit',
    id: r.userId || r.unitId || '',
  }));
}

function normalizeSigners(list) {
  if (!Array.isArray(list)) return [];
  return list.map((s) => ({ userId: s.userId || '', title: s.title || '', role: s.role || 'signer' }));
}

function normalizeWorkflow(list) {
  if (!Array.isArray(list)) return [];
  return list.map((w) => ({
    title: w.title || '',
    action: w.action || 'review',
    target: w.userId ? 'user' : w.unitId ? 'unit' : 'user',
    id: w.userId || w.unitId || '',
    comment: w.comment || '',
  }));
}

export default function LetterForm({ letter = null, mode = 'new', replyToId = null, parentLetter = null }) {
  const router = useRouter();
  const isEdit = mode === 'edit' && letter;

  const [kind, setKind] = useState(letter?.kind || parentLetter?.kind || 'outgoing');
  const [docType, setDocType] = useState(letter?.docType || 'letter');
  const [subject, setSubject] = useState(letter?.subject || (parentLetter ? `پاسخ: ${parentLetter.subject}` : ''));
  const [summary, setSummary] = useState(letter?.summary || '');
  const [body, setBody] = useState(letter?.body || '');
  const [priority, setPriority] = useState(letter?.priority || 'normal');
  const [confidentiality, setConfidentiality] = useState(letter?.confidentiality || 'normal');
  const [deliveryMethod, setDeliveryMethod] = useState(letter?.deliveryMethod || '');
  const [letterNo, setLetterNo] = useState(letter?.letterNo || '');
  const [archiveNo, setArchiveNo] = useState(letter?.archiveNo || '');
  const [pageCount, setPageCount] = useState(letter?.pageCount != null ? String(letter.pageCount) : '');
  const [copies, setCopies] = useState(letter?.copies != null ? String(letter.copies) : '1');
  const [tagsText, setTagsText] = useState(Array.isArray(letter?.tags) ? letter.tags.join('، ') : '');
  const [counterpartyId, setCounterpartyId] = useState(letter?.counterpartyId || '');
  const [senderName, setSenderName] = useState(letter?.senderName || '');
  const [senderTitle, setSenderTitle] = useState(letter?.senderTitle || '');
  const [senderOrg, setSenderOrg] = useState(letter?.senderOrg || '');
  const [recipientName, setRecipientName] = useState(letter?.recipientName || '');
  const [recipientTitle, setRecipientTitle] = useState(letter?.recipientTitle || '');
  const [recipientOrg, setRecipientOrg] = useState(letter?.recipientOrg || '');
  const [sourceUnitId, setSourceUnitId] = useState(letter?.sourceUnitId || '');
  const [targetUnitId, setTargetUnitId] = useState(letter?.targetUnitId || '');
  const [letterDate, setLetterDate] = useState(letter?.letterDate || '');
  const [receivedDate, setReceivedDate] = useState(letter?.receivedDate || '');
  const [dueDate, setDueDate] = useState(letter?.dueDate || '');

  const [recipients, setRecipients] = useState(() => (isEdit ? normalizeRecipients(letter.recipients) : []));
  const [signatures, setSignatures] = useState(() => (isEdit ? normalizeSigners(letter.signatures) : []));
  const [workflow, setWorkflow] = useState(() => (isEdit ? normalizeWorkflow(letter.workflowSteps) : []));
  const [register, setRegister] = useState(false);

  const [units, setUnits] = useState([]);
  const [staff, setStaff] = useState([]);
  const [counterparties, setCounterparties] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [templateId, setTemplateId] = useState('');
  const [loadingRefs, setLoadingRefs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch('/api/admin/letters/units').then((r) => r.json()).catch(() => null),
      fetch('/api/admin/letters/staff').then((r) => r.json()).catch(() => null),
      fetch('/api/admin/letters/counterparties?active=1').then((r) => r.json()).catch(() => null),
      fetch('/api/admin/letters/templates?active=1').then((r) => r.json()).catch(() => null),
    ]).then(([u, s, c, t]) => {
      if (!alive) return;
      if (u?.ok) setUnits((u.items || []).filter((x) => x.active !== false));
      if (s?.ok) setStaff(s.items || []);
      if (c?.ok) setCounterparties(c.items || []);
      if (t?.ok) setTemplates(t.items || []);
      setLoadingRefs(false);
    });
    return () => { alive = false; };
  }, []);

  const staffMap = useMemo(() => {
    const map = new Map();
    for (const s of staff) map.set(s.id, s);
    return map;
  }, [staff]);

  const staffName = (id) => staffMap.get(id)?.name || '';

  const applyTemplate = (id) => {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    if (t.kind) setKind(t.kind);
    if (t.docType) setDocType(t.docType);
    const vars = {
      موضوع: subject || t.subject || '',
      شماره: letterNo || '',
      تاریخ: letterDate ? formatShamsi(letterDate) : '',
      فرستنده: [senderName, senderOrg].filter(Boolean).join(' '),
      گیرنده: [recipientName, recipientOrg].filter(Boolean).join(' '),
      سازمان: recipientOrg || senderOrg || '',
    };
    if (t.subject) setSubject(applyTemplateVars(t.subject, vars));
    let b = applyTemplateVars(t.body || '', vars);
    if (t.letterhead) b = `${applyTemplateVars(t.letterhead, vars)}\n\n${b}`;
    if (b) setBody(b);
  };

  const updateList = (setter, index, patch) => {
    setter((rows) => rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };
  const removeFromList = (setter, index) => {
    setter((rows) => rows.filter((_, i) => i !== index));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!subject.trim()) {
      setError('موضوع نامه را وارد کنید.');
      return;
    }
    const fields = {
      kind,
      docType,
      subject: subject.trim(),
      summary,
      body,
      priority,
      confidentiality,
      deliveryMethod: deliveryMethod || null,
      letterNo,
      archiveNo,
      pageCount: pageCount === '' ? null : Number(pageCount),
      copies: copies === '' ? 1 : Number(copies),
      tags: splitTags(tagsText),
      counterpartyId: counterpartyId || null,
      senderName,
      senderTitle,
      senderOrg,
      recipientName,
      recipientTitle,
      recipientOrg,
      sourceUnitId: sourceUnitId || null,
      targetUnitId: targetUnitId || null,
      letterDate: letterDate || null,
      receivedDate: receivedDate || null,
      dueDate: dueDate || null,
    };

    const recipientsPayload = recipients
      .filter((r) => r.id)
      .map((r) => ({
        kind: r.kind,
        userId: r.target === 'user' ? r.id : null,
        unitId: r.target === 'unit' ? r.id : null,
        userName: r.target === 'user' ? staffName(r.id) : null,
      }));

    setSaving(true);
    try {
      if (isEdit) {
        const res = await fetch(`/api/admin/letters/${letter.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...fields, recipients: recipientsPayload }),
        });
        const json = await res.json();
        if (!res.ok || !json?.ok) throw new Error(json?.error || 'ذخیرهٔ تغییرات ناموفق بود.');
        router.push(`/dashboard/admin/letters/${letter.id}`);
        router.refresh();
      } else {
        const payload = {
          ...fields,
          inReplyToId: replyToId || undefined,
          recipients: recipientsPayload,
          signatures: signatures
            .filter((s) => s.userId)
            .map((s, i) => ({ userId: s.userId, userName: staffName(s.userId), title: s.title, role: s.role, order: i })),
          workflow: workflow
            .filter((w) => w.title || w.id)
            .map((w, i) => ({
              title: w.title,
              action: w.action,
              userId: w.target === 'user' ? w.id || null : null,
              unitId: w.target === 'unit' ? w.id || null : null,
              userName: w.target === 'user' ? staffName(w.id) : null,
              comment: w.comment,
              order: i,
            })),
          register: Boolean(register),
        };
        const res = await fetch('/api/admin/letters', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok || !json?.ok) throw new Error(json?.error || 'ثبت نامه ناموفق بود.');
        router.push(`/dashboard/admin/letters/${json.id}`);
        router.refresh();
      }
    } catch (err) {
      setError(err?.message || 'خطا در ذخیرهٔ نامه');
      setSaving(false);
    }
  };

  const isIncoming = kind === 'incoming';

  return (
    <form className="letters-form" onSubmit={submit}>
      {isEdit ? (
        <p className="letters-note">
          در ویرایش، فیلدهای اصلی و فهرست گیرندگان به‌روزرسانی می‌شوند. امضاها، گردش کار، پیوست‌ها و ارجاع‌ها از صفحهٔ نامه مدیریت می‌شوند.
        </p>
      ) : null}
      {parentLetter ? (
        <p className="letters-note">
          این نامه پاسخ به «{parentLetter.subject}» است{parentLetter.registerNo ? ` (شماره ثبت ${faDigits(parentLetter.registerNo)})` : ''}.
        </p>
      ) : null}

      {templates.length && !isEdit ? (
        <section className="letters-section">
          <h2 className="letters-section__title">شروع از قالب</h2>
          <div className="letters-inline">
            <select className="form-input" value={templateId} onChange={(e) => applyTemplate(e.target.value)}>
              <option value="">— بدون قالب (نامهٔ خالی) —</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <span className="form-hint">
              {TEMPLATE_VARIABLES.slice(0, 4).map((v) => v.key).join(' • ')} به‌طور خودکار جایگذاری می‌شوند.
            </span>
          </div>
        </section>
      ) : null}

      <section className="letters-section">
        <h2 className="letters-section__title">مشخصات نامه</h2>
        <div className="letters-grid letters-grid--3">
          <div className="form-group">
            <label className="form-label">نوع نامه</label>
            <select className="form-input" value={kind} onChange={(e) => setKind(e.target.value)}>
              {LETTER_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">نوع سند</label>
            <select className="form-input" value={docType} onChange={(e) => setDocType(e.target.value)}>
              {DOC_TYPES.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">اولویت</label>
            <select className="form-input" value={priority} onChange={(e) => setPriority(e.target.value)}>
              {PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">موضوع نامه <span className="letters-req">*</span></label>
          <input className="form-input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} placeholder="موضوع نامه را بنویسید" required />
        </div>

        <div className="letters-grid letters-grid--3">
          <div className="form-group">
            <label className="form-label">سطح محرمانگی</label>
            <select className="form-input" value={confidentiality} onChange={(e) => setConfidentiality(e.target.value)}>
              {CONFIDENTIALITIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">روش ارسال / تحویل</label>
            <select className="form-input" value={deliveryMethod} onChange={(e) => setDeliveryMethod(e.target.value)}>
              <option value="">— انتخاب نشده —</option>
              {DELIVERY_METHODS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">برچسب‌ها (با ویرگول جدا کنید)</label>
            <input className="form-input" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="مثلاً: قرارداد، بودجه" />
          </div>
        </div>

        <div className="letters-grid letters-grid--3">
          <div className="form-group">
            <label className="form-label">شماره نامه (دستی)</label>
            <input className="form-input" value={letterNo} onChange={(e) => setLetterNo(e.target.value)} maxLength={80} placeholder="شماره مندرج روی نامه" />
          </div>
          <div className="form-group">
            <label className="form-label">شماره بایگانی</label>
            <input className="form-input" value={archiveNo} onChange={(e) => setArchiveNo(e.target.value)} maxLength={80} />
          </div>
          <div className="letters-grid letters-grid--2">
            <div className="form-group">
              <label className="form-label">تعداد صفحه</label>
              <input className="form-input" type="number" min="0" value={pageCount} onChange={(e) => setPageCount(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">تعداد نسخه</label>
              <input className="form-input" type="number" min="1" value={copies} onChange={(e) => setCopies(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">خلاصه / چکیده</label>
          <textarea className="form-input" rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={600} placeholder="خلاصه‌ای کوتاه از مضمون نامه" />
        </div>

        <div className="form-group">
          <label className="form-label">متن نامه</label>
          <textarea className="form-input letters-body" rows={10} value={body} onChange={(e) => setBody(e.target.value)} placeholder="متن کامل نامه…" />
        </div>
      </section>

      <section className="letters-section">
        <h2 className="letters-section__title">طرف‌های بیرون‌سازمانی</h2>
        <div className="form-group">
          <label className="form-label">طرف مکاتبه (از دفترچهٔ طرف‌ها)</label>
          <select className="form-input" value={counterpartyId} onChange={(e) => setCounterpartyId(e.target.value)}>
            <option value="">— بدون طرف مکاتبه —</option>
            {counterparties.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        {isIncoming ? (
          <div className="letters-grid letters-grid--3">
            <div className="form-group">
              <label className="form-label">نام فرستنده</label>
              <input className="form-input" value={senderName} onChange={(e) => setSenderName(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">سمت فرستنده</label>
              <input className="form-input" value={senderTitle} onChange={(e) => setSenderTitle(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">سازمان فرستنده</label>
              <input className="form-input" value={senderOrg} onChange={(e) => setSenderOrg(e.target.value)} />
            </div>
          </div>
        ) : (
          <div className="letters-grid letters-grid--3">
            <div className="form-group">
              <label className="form-label">نام گیرنده</label>
              <input className="form-input" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">سمت گیرنده</label>
              <input className="form-input" value={recipientTitle} onChange={(e) => setRecipientTitle(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">سازمان گیرنده</label>
              <input className="form-input" value={recipientOrg} onChange={(e) => setRecipientOrg(e.target.value)} />
            </div>
          </div>
        )}
      </section>

      <section className="letters-section">
        <h2 className="letters-section__title">واحدها و تاریخ‌ها</h2>
        <div className="letters-grid letters-grid--2">
          <div className="form-group">
            <label className="form-label">واحد فرستنده / مبدأ</label>
            <select className="form-input" value={sourceUnitId} onChange={(e) => setSourceUnitId(e.target.value)}>
              <option value="">— بدون واحد —</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">واحد گیرنده / مقصد</label>
            <select className="form-input" value={targetUnitId} onChange={(e) => setTargetUnitId(e.target.value)}>
              <option value="">— بدون واحد —</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
        </div>
        <div className="letters-grid letters-grid--3">
          <div className="form-group">
            <label className="form-label">تاریخ نامه</label>
            <ShamsiDateField value={letterDate} onChange={setLetterDate} label="تاریخ نامه" />
          </div>
          <div className="form-group">
            <label className="form-label">تاریخ دریافت</label>
            <ShamsiDateField value={receivedDate} onChange={setReceivedDate} label="تاریخ دریافت" />
          </div>
          <div className="form-group">
            <label className="form-label">مهلت پاسخ / اقدام</label>
            <ShamsiDateField value={dueDate} onChange={setDueDate} label="مهلت" />
          </div>
        </div>
      </section>

      <section className="letters-section">
        <div className="letters-section__head">
          <h2 className="letters-section__title">گیرندگان داخلی (به، رونوشت، رونوشت پنهان)</h2>
          <button type="button" className="btn btn--outline btn--sm" onClick={() => setRecipients((r) => [...r, { ...EMPTY_RECIPIENT }])}>
            <Icon name="plus" size={14} /> افزودن گیرنده
          </button>
        </div>
        {recipients.length === 0 ? (
          <p className="form-hint">گیرنده‌ای انتخاب نشده است. می‌توانید کارکنان یا واحدها را اضافه کنید.</p>
        ) : (
          <div className="letters-rows">
            {recipients.map((r, i) => (
              <div className="letters-row" key={i}>
                <select className="form-input" value={r.kind} onChange={(e) => updateList(setRecipients, i, { kind: e.target.value })}>
                  {RECIPIENT_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
                </select>
                <select className="form-input" value={r.target} onChange={(e) => updateList(setRecipients, i, { target: e.target.value, id: '' })}>
                  <option value="user">کارمند</option>
                  <option value="unit">واحد سازمانی</option>
                </select>
                <select className="form-input" value={r.id} onChange={(e) => updateList(setRecipients, i, { id: e.target.value })}>
                  <option value="">— انتخاب کنید —</option>
                  {r.target === 'unit'
                    ? units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)
                    : staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.title ? ` — ${s.title}` : ''}</option>)}
                </select>
                <button type="button" className="btn btn--outline btn--sm letters-row__del" onClick={() => removeFromList(setRecipients, i)} aria-label="حذف گیرنده">
                  <Icon name="trash" size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {!isEdit ? (
        <>
          <section className="letters-section">
            <div className="letters-section__head">
              <h2 className="letters-section__title">امضاکنندگان و پاراف‌ها</h2>
              <button type="button" className="btn btn--outline btn--sm" onClick={() => setSignatures((s) => [...s, { ...EMPTY_SIGNER }])}>
                <Icon name="plus" size={14} /> افزودن امضاکننده
              </button>
            </div>
            {signatures.length === 0 ? (
              <p className="form-hint">امضاکننده‌ای تعیین نشده است.</p>
            ) : (
              <div className="letters-rows">
                {signatures.map((s, i) => (
                  <div className="letters-row" key={i}>
                    <select className="form-input" value={s.userId} onChange={(e) => updateList(setSignatures, i, { userId: e.target.value })}>
                      <option value="">— انتخاب کارمند —</option>
                      {staff.map((x) => <option key={x.id} value={x.id}>{x.name}{x.title ? ` — ${x.title}` : ''}</option>)}
                    </select>
                    <input className="form-input" placeholder="سمت (اختیاری)" value={s.title} onChange={(e) => updateList(setSignatures, i, { title: e.target.value })} />
                    <select className="form-input" value={s.role} onChange={(e) => updateList(setSignatures, i, { role: e.target.value })}>
                      {SIGN_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                    </select>
                    <button type="button" className="btn btn--outline btn--sm letters-row__del" onClick={() => removeFromList(setSignatures, i)} aria-label="حذف امضاکننده">
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="letters-section">
            <div className="letters-section__head">
              <h2 className="letters-section__title">گردش کار (مراحل اقدام به ترتیب)</h2>
              <button type="button" className="btn btn--outline btn--sm" onClick={() => setWorkflow((w) => [...w, { ...EMPTY_STEP }])}>
                <Icon name="plus" size={14} /> افزودن مرحله
              </button>
            </div>
            {workflow.length === 0 ? (
              <p className="form-hint">مرحله‌ای تعریف نشده است. مراحل به ترتیب اجرا می‌شوند و مرحلهٔ بعد پس از اتمام مرحلهٔ قبل فعال می‌شود.</p>
            ) : (
              <div className="letters-rows">
                {workflow.map((w, i) => (
                  <div className="letters-row letters-row--wrap" key={i}>
                    <span className="letters-row__num">{faDigits(i + 1)}</span>
                    <input className="form-input" placeholder="عنوان مرحله (مثلاً: بررسی کارشناس)" value={w.title} onChange={(e) => updateList(setWorkflow, i, { title: e.target.value })} />
                    <select className="form-input" value={w.action} onChange={(e) => updateList(setWorkflow, i, { action: e.target.value })}>
                      {WORKFLOW_ACTIONS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
                    </select>
                    <select className="form-input" value={w.target} onChange={(e) => updateList(setWorkflow, i, { target: e.target.value, id: '' })}>
                      <option value="user">کارمند</option>
                      <option value="unit">واحد سازمانی</option>
                    </select>
                    <select className="form-input" value={w.id} onChange={(e) => updateList(setWorkflow, i, { id: e.target.value })}>
                      <option value="">— انتخاب —</option>
                      {w.target === 'unit'
                        ? units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)
                        : staff.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select>
                    <input className="form-input" placeholder="توضیح/دستور (اختیاری)" value={w.comment} onChange={(e) => updateList(setWorkflow, i, { comment: e.target.value })} />
                    <button type="button" className="btn btn--outline btn--sm letters-row__del" onClick={() => removeFromList(setWorkflow, i)} aria-label="حذف مرحله">
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <label className="letters-check">
            <input type="checkbox" checked={register} onChange={(e) => setRegister(e.target.checked)} />
            <span>ثبت و شماره‌گذاری فوری نامه (به‌جای ذخیره به‌صورت پیش‌نویس)</span>
          </label>
        </>
      ) : null}

      {error ? <p className="form-error">{error}</p> : null}

      <div className="letters-form__actions">
        <button type="submit" className="btn btn--gold" disabled={saving || (loadingRefs && templates.length > 0)}>
          <Icon name={saving ? 'clock' : 'check'} size={16} />
          {saving ? 'در حال ذخیره…' : isEdit ? 'ذخیرهٔ تغییرات' : 'ثبت نامه'}
        </button>
        <Link href={isEdit ? `/dashboard/admin/letters/${letter.id}` : '/dashboard/admin/letters'} className="btn btn--outline">
          انصراف
        </Link>
      </div>
    </form>
  );
}
