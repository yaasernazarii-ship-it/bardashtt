'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import ShamsiDateField from './ShamsiDateField';
import {
  KIND_LABEL,
  DOC_TYPE_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  PRIORITY_LABEL,
  CONFIDENTIALITY_LABEL,
  DELIVERY_LABEL,
  RECIPIENT_KIND_LABEL,
  SIGN_ROLE_LABEL,
  SIGN_STATUS_LABEL,
  WORKFLOW_ACTIONS,
  WORKFLOW_ACTION_LABEL,
  WORKFLOW_STATUS_LABEL,
  REFERRAL_STATUSES,
  REFERRAL_STATUS_LABEL,
  PRIORITIES,
  SIGN_ROLES,
  EVENT_TYPE_LABEL,
  formatShamsi,
  faDigits,
  tehranDateKey,
} from '@/lib/letters';

const TRANSITIONS = {
  draft: ['registered', 'canceled'],
  registered: ['in_progress', 'pending_signature', 'dispatched', 'answered', 'archived', 'canceled'],
  in_progress: ['pending_signature', 'dispatched', 'answered', 'archived', 'canceled'],
  pending_signature: ['in_progress', 'signed', 'dispatched', 'canceled'],
  signed: ['dispatched', 'answered', 'archived', 'canceled'],
  dispatched: ['answered', 'archived', 'canceled'],
  answered: ['archived', 'canceled'],
  archived: ['in_progress', 'dispatched', 'answered'],
  canceled: ['draft', 'registered'],
};

const REF_OPEN = ['new', 'seen', 'in_progress'];

function faDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('fa-IR', {
    timeZone: 'Asia/Tehran',
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function faSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${faDigits(bytes)} بایت`;
  if (bytes < 1024 * 1024) return `${faDigits((bytes / 1024).toFixed(0))} کیلوبایت`;
  return `${faDigits((bytes / (1024 * 1024)).toFixed(1))} مگابایت`;
}

async function api(url, method = 'GET', body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  let json = null;
  try { json = await res.json(); } catch { /* ignore */ }
  if (!res.ok || !json?.ok) throw new Error(json?.error || 'عملیات ناموفق بود.');
  return json;
}

function Info({ label, children }) {
  return (
    <div className="letters-info__item">
      <span className="letters-info__label">{label}</span>
      <span className="letters-info__value">{children || '—'}</span>
    </div>
  );
}

function Empty({ children }) {
  return <p className="letters-empty">{children}</p>;
}

export default function LetterDetail({ initial, viewer: viewerProp }) {
  const router = useRouter();
  const [letter, setLetter] = useState(initial);
  const [viewer, setViewer] = useState(viewerProp);
  const [tab, setTab] = useState('letter');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [comments, setComments] = useState({});

  const [statusNext, setStatusNext] = useState('');
  const [statusNote, setStatusNote] = useState('');

  const [uploading, setUploading] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  const [staff, setStaff] = useState([]);
  const [units, setUnits] = useState([]);

  // فرم‌ها
  const [refTarget, setRefTarget] = useState('user');
  const [refId, setRefId] = useState('');
  const [refPriority, setRefPriority] = useState('normal');
  const [refDue, setRefDue] = useState('');
  const [refNote, setRefNote] = useState('');
  const [refInstruction, setRefInstruction] = useState('');

  const [signerId, setSignerId] = useState('');
  const [signerTitle, setSignerTitle] = useState('');
  const [signerRole, setSignerRole] = useState('signer');

  const [stepTitle, setStepTitle] = useState('');
  const [stepAction, setStepAction] = useState('review');
  const [stepTarget, setStepTarget] = useState('user');
  const [stepId, setStepId] = useState('');
  const [stepComment, setStepComment] = useState('');

  const [fuTitle, setFuTitle] = useState('');
  const [fuDue, setFuDue] = useState('');
  const [fuUser, setFuUser] = useState('');
  const [fuNote, setFuNote] = useState('');

  const [noteBody, setNoteBody] = useState('');

  const reload = useCallback(async () => {
    const res = await fetch(`/api/admin/letters/${letter.id}`);
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok) {
      setLetter(json.letter);
      setViewer(json.viewer);
    }
  }, [letter.id]);

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch('/api/admin/letters/staff').then((r) => r.json()).catch(() => null),
      fetch('/api/admin/letters/units').then((r) => r.json()).catch(() => null),
    ]).then(([s, u]) => {
      if (!alive) return;
      if (s?.ok) setStaff(s.items || []);
      if (u?.ok) setUnits((u.items || []).filter((x) => x.active !== false));
    });
    return () => { alive = false; };
  }, []);

  const run = async (key, fn, okMessage = '') => {
    setBusy(key);
    setError('');
    setNotice('');
    try {
      await fn();
      await reload();
      if (okMessage) setNotice(okMessage);
    } catch (err) {
      setError(err?.message || 'عملیات ناموفق بود.');
    } finally {
      setBusy('');
    }
  };

  const staffName = useCallback((id) => staff.find((s) => s.id === id)?.name || '', [staff]);

  const isClosed = ['archived', 'canceled'].includes(letter.status);
  const canEdit = viewer.isFullManager || letter.createdById === viewer.id;
  const canDelete = viewer.isFullManager || ['draft', 'canceled'].includes(letter.status);
  const nextStatuses = TRANSITIONS[letter.status] || [];
  const todayKey = tehranDateKey();

  const counts = useMemo(() => ({
    workflow: letter.workflowSteps?.length || 0,
    referrals: (letter.referrals || []).filter((r) => REF_OPEN.includes(r.status)).length,
    followups: (letter.followups || []).filter((f) => !f.done).length,
    notes: letter.notes?.length || 0,
    events: letter.events?.length || 0,
    attachments: letter.attachments?.length || 0,
  }), [letter]);

  const changeStatus = (e) => {
    e.preventDefault();
    if (!statusNext) return;
    run('status', () => api(`/api/admin/letters/${letter.id}/status`, 'POST', { status: statusNext, note: statusNote }), 'وضعیت نامه تغییر کرد.')
      .then(() => { setStatusNext(''); setStatusNote(''); });
  };

  const removeLetter = async () => {
    if (!window.confirm('این نامه و پیوست‌ها و تاریخچهٔ آن حذف می‌شود. مطمئن هستید؟')) return;
    setBusy('delete');
    setError('');
    try {
      await api(`/api/admin/letters/${letter.id}`, 'DELETE');
      router.push('/dashboard/admin/letters');
      router.refresh();
    } catch (err) {
      setError(err?.message || 'حذف نامه ناموفق بود.');
      setBusy('');
    }
  };

  const uploadAttachment = async (e) => {
    e.preventDefault();
    const input = e.currentTarget.querySelector('input[type="file"]');
    const file = input?.files?.[0];
    if (!file) { setError('فایلی انتخاب نشده است.'); return; }
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('letterId', letter.id);
      fd.append('file', file);
      const res = await fetch('/api/admin/letters/upload', { method: 'POST', body: fd });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'بارگذاری فایل ناموفق بود.');
      await reload();
      setFileInputKey((k) => k + 1);
      setNotice('پیوست بارگذاری شد.');
    } catch (err) {
      setError(err?.message || 'بارگذاری فایل ناموفق بود.');
    } finally {
      setUploading(false);
    }
  };

  const deleteAttachment = (id) => {
    if (!window.confirm('این پیوست حذف شود؟')) return;
    run(`att-${id}`, () => api(`/api/admin/letters/attachments/${id}`, 'DELETE'), 'پیوست حذف شد.');
  };

  const submitReferral = (e) => {
    e.preventDefault();
    if (!refId) { setError('مقصد ارجاع را انتخاب کنید.'); return; }
    run('ref-add', () => api(`/api/admin/letters/${letter.id}/referrals`, 'POST', {
      toUserId: refTarget === 'user' ? refId : null,
      toUnitId: refTarget === 'unit' ? refId : null,
      priority: refPriority,
      dueDate: refDue || null,
      note: refNote,
      instruction: refInstruction,
    }), 'ارجاع ثبت شد.').then(() => {
      setRefId(''); setRefDue(''); setRefNote(''); setRefInstruction(''); setRefPriority('normal');
    });
  };

  const patchReferral = (r, patch) => {
    run(`ref-${r.id}`, () => api(`/api/admin/letters/${letter.id}/referrals/${r.id}`, 'PATCH', patch), 'ارجاع به‌روزرسانی شد.');
  };

  const addSigner = (e) => {
    e.preventDefault();
    if (!signerId) { setError('امضاکننده را انتخاب کنید.'); return; }
    run('signer-add', () => api(`/api/admin/letters/${letter.id}/signatures`, 'POST', {
      signers: [{ userId: signerId, userName: staffName(signerId), title: signerTitle, role: signerRole, order: (letter.signatures?.length || 0) }],
    }), 'امضاکننده اضافه شد.').then(() => { setSignerId(''); setSignerTitle(''); setSignerRole('signer'); });
  };

  const actSignature = (sig, action) => {
    const comment = comments[`sig:${sig.id}`] || '';
    if (action === 'reject' && !comment.trim()) { setError('برای رد امضا، علت را بنویسید.'); return; }
    run(`sig-${sig.id}`, () => api(`/api/admin/letters/${letter.id}/signatures/${sig.id}`, 'PATCH', { action, comment }), action === 'sign' ? 'امضا ثبت شد.' : 'امضا رد شد.');
  };

  const submitStep = (e) => {
    e.preventDefault();
    if (!stepTitle.trim() && !stepId) { setError('عنوان یا مسئول مرحله را مشخص کنید.'); return; }
    run('step-add', () => api(`/api/admin/letters/${letter.id}/workflow`, 'POST', {
      title: stepTitle,
      action: stepAction,
      userId: stepTarget === 'user' ? stepId || null : null,
      unitId: stepTarget === 'unit' ? stepId || null : null,
      userName: stepTarget === 'user' ? staffName(stepId) : null,
      comment: stepComment,
    }), 'مرحله اضافه شد.').then(() => { setStepTitle(''); setStepAction('review'); setStepId(''); setStepComment(''); });
  };

  const actStep = (step, status) => {
    const comment = comments[`step:${step.id}`] || '';
    run(`step-${step.id}`, () => api(`/api/admin/letters/${letter.id}/workflow/${step.id}`, 'PATCH', { status, comment }), 'مرحله به‌روزرسانی شد.');
  };

  const deleteStep = (step) => {
    if (!window.confirm('این مرحله حذف شود؟')) return;
    run(`step-del-${step.id}`, () => api(`/api/admin/letters/${letter.id}/workflow/${step.id}`, 'DELETE'), 'مرحله حذف شد.');
  };

  const submitFollowup = (e) => {
    e.preventDefault();
    run('fu-add', () => api(`/api/admin/letters/${letter.id}/followups`, 'POST', {
      title: fuTitle,
      dueDate: fuDue || null,
      userId: fuUser || null,
      note: fuNote,
    }), 'پیگیری ثبت شد.').then(() => { setFuTitle(''); setFuDue(''); setFuUser(''); setFuNote(''); });
  };

  const patchFollowup = (f, patch) => {
    run(`fu-${f.id}`, () => api(`/api/admin/letters/${letter.id}/followups/${f.id}`, 'PATCH', patch), 'پیگیری به‌روزرسانی شد.');
  };

  const deleteFollowup = (f) => {
    if (!window.confirm('این پیگیری حذف شود؟')) return;
    run(`fu-del-${f.id}`, () => api(`/api/admin/letters/${letter.id}/followups/${f.id}`, 'DELETE'), 'پیگیری حذف شد.');
  };

  const submitNote = (e) => {
    e.preventDefault();
    if (!noteBody.trim()) { setError('متن یادداشت را بنویسید.'); return; }
    run('note-add', () => api(`/api/admin/letters/${letter.id}/notes`, 'POST', { body: noteBody }), 'یادداشت ثبت شد.')
      .then(() => setNoteBody(''));
  };

  const deleteNote = (n) => {
    if (!window.confirm('این یادداشت حذف شود؟')) return;
    run(`note-del-${n.id}`, () => api(`/api/admin/letters/${letter.id}/notes?noteId=${encodeURIComponent(n.id)}`, 'DELETE'), 'یادداشت حذف شد.');
  };

  const tabs = [
    { key: 'letter', label: 'مشخصات و متن' },
    { key: 'workflow', label: `امضا و گردش کار${counts.workflow ? ` (${faDigits(counts.workflow)})` : ''}` },
    { key: 'referrals', label: `ارجاع‌ها${counts.referrals ? ` (${faDigits(counts.referrals)})` : ''}` },
    { key: 'followups', label: `پیگیری‌ها${counts.followups ? ` (${faDigits(counts.followups)})` : ''}` },
    { key: 'notes', label: `یادداشت‌ها${counts.notes ? ` (${faDigits(counts.notes)})` : ''}` },
    { key: 'events', label: 'تاریخچه' },
  ];

  const senders = letter.kind === 'incoming';
  const refTargets = refTarget === 'unit'
    ? units.map((u) => ({ id: u.id, label: u.name }))
    : staff.map((s) => ({ id: s.id, label: `${s.name}${s.title ? ` — ${s.title}` : ''}` }));

  return (
    <div className="letters-detail">
      <div className="letters-detail__head">
        <div className="letters-detail__title">
          <Link href="/dashboard/admin/letters" className="letters-back">
            <Icon name="arrowLeft" size={14} /> بازگشت به فهرست نامه‌ها
          </Link>
          <h1>{letter.subject}</h1>
          <div className="letters-item__tags">
            <span className="letters-tag letters-tag--dark">{KIND_LABEL[letter.kind] || letter.kind}</span>
            <span className="letters-tag letters-tag--blue">{DOC_TYPE_LABEL[letter.docType] || letter.docType}</span>
            <span className={`letters-tag letters-tag--${STATUS_TONE[letter.status] || 'muted'}`}>{STATUS_LABEL[letter.status] || letter.status}</span>
            {letter.priority !== 'normal' ? <span className="letters-tag letters-tag--red">{PRIORITY_LABEL[letter.priority]}</span> : null}
            {letter.confidentiality !== 'normal' ? <span className="letters-tag letters-tag--gold">{CONFIDENTIALITY_LABEL[letter.confidentiality]}</span> : null}
          </div>
          <div className="letters-item__nums">
            {letter.registerNo ? <span>شماره ثبت: <strong>{faDigits(letter.registerNo)}</strong></span> : null}
            {letter.indicatorNo ? <span>شماره اندیکاتور: <strong>{faDigits(letter.indicatorNo)}</strong></span> : null}
            {letter.letterNo ? <span>شماره نامه: <strong>{faDigits(letter.letterNo)}</strong></span> : null}
            {letter.publicCode ? <span>کد رهگیری: <strong>{letter.publicCode}</strong></span> : null}
            <span>ایجاد توسط: {letter.createdByName || '—'}</span>
          </div>
        </div>

        <div className="letters-detail__actions">
          <Link href={`/dashboard/admin/letters/${letter.id}/print`} target="_blank" className="btn btn--outline btn--sm">
            <Icon name="fileText" size={14} /> چاپ نامه
          </Link>
          {canEdit ? (
            <Link href={`/dashboard/admin/letters/${letter.id}/edit`} className="btn btn--outline btn--sm">
              <Icon name="edit" size={14} /> ویرایش
            </Link>
          ) : null}
          {!isClosed ? (
            <Link href={`/dashboard/admin/letters/new?replyTo=${letter.id}`} className="btn btn--outline btn--sm">
              <Icon name="chat" size={14} /> ثبت پاسخ
            </Link>
          ) : null}
          {canDelete ? (
            <button type="button" className="btn btn--danger btn--sm" onClick={removeLetter} disabled={busy === 'delete'}>
              <Icon name="trash" size={14} /> حذف
            </button>
          ) : null}
        </div>
      </div>

      {error ? <p className="form-error">{error}</p> : null}
      {notice ? <p className="letters-success">{notice}</p> : null}

      {nextStatuses.length > 0 ? (
        <form className="letters-statusbar" onSubmit={changeStatus}>
          <label className="letters-statusbar__label">تغییر وضعیت:</label>
          <select className="form-input" value={statusNext} onChange={(e) => setStatusNext(e.target.value)}>
            <option value="">— وضعیت جدید —</option>
            {nextStatuses.map((s) => <option key={s} value={s}>{STATUS_LABEL[s] || s}</option>)}
          </select>
          <input className="form-input" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder="توضیح تغییر وضعیت (اختیاری)" maxLength={400} />
          <button type="submit" className="btn btn--gold btn--sm" disabled={!statusNext || busy === 'status'}>
            <Icon name="check" size={14} /> اعمال
          </button>
        </form>
      ) : null}

      <div className="letters-tabs letters-tabs--detail">
        {tabs.map((t) => (
          <button type="button" key={t.key} className={`letters-tab${tab === t.key ? ' is-active' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'letter' ? (
        <div className="letters-detail__body">
          <section className="letters-section">
            <h2 className="letters-section__title">مشخصات نامه</h2>
            <div className="letters-info">
              <Info label="نوع نامه">{KIND_LABEL[letter.kind]}</Info>
              <Info label="نوع سند">{DOC_TYPE_LABEL[letter.docType]}</Info>
              <Info label="وضعیت">{STATUS_LABEL[letter.status]}</Info>
              <Info label="اولویت">{PRIORITY_LABEL[letter.priority]}</Info>
              <Info label="محرمانگی">{CONFIDENTIALITY_LABEL[letter.confidentiality]}</Info>
              <Info label="روش ارسال">{letter.deliveryMethod ? DELIVERY_LABEL[letter.deliveryMethod] : null}</Info>
              <Info label="تاریخ نامه">{letter.letterDate ? formatShamsi(letter.letterDate) : null}</Info>
              <Info label="تاریخ دریافت">{letter.receivedDate ? formatShamsi(letter.receivedDate) : null}</Info>
              <Info label="مهلت پاسخ/اقدام">
                {letter.dueDate ? (
                  <span className={!isClosed && letter.dueDate < todayKey ? 'letters-item__due--over' : undefined}>
                    {formatShamsi(letter.dueDate)}
                  </span>
                ) : null}
              </Info>
              <Info label="واحد مبدأ">{letter.sourceUnit?.name}</Info>
              <Info label="واحد مقصد">{letter.targetUnit?.name}</Info>
              <Info label="شماره بایگانی">{letter.archiveNo ? faDigits(letter.archiveNo) : null}</Info>
              <Info label="تعداد صفحه">{letter.pageCount != null ? faDigits(letter.pageCount) : null}</Info>
              <Info label="تعداد نسخه">{letter.copies != null ? faDigits(letter.copies) : null}</Info>
              <Info label="طرف مکاتبه">{letter.counterparty?.name}</Info>
              <Info label="تاریخ ثبت سامانه">{faDate(letter.createdAt)}</Info>
              <Info label="آخرین به‌روزرسانی">{faDate(letter.updatedAt)}</Info>
            </div>
            {Array.isArray(letter.tags) && letter.tags.length > 0 ? (
              <div className="letters-item__tags" style={{ marginTop: 12 }}>
                {letter.tags.map((t) => <span key={t} className="letters-tag letters-tag--muted">#{t}</span>)}
              </div>
            ) : null}
          </section>

          <section className="letters-section">
            <h2 className="letters-section__title">فرستنده و گیرنده</h2>
            <div className="letters-info">
              {senders ? (
                <>
                  <Info label="نام فرستنده">{letter.senderName}</Info>
                  <Info label="سمت فرستنده">{letter.senderTitle}</Info>
                  <Info label="سازمان فرستنده">{letter.senderOrg}</Info>
                  <Info label="گیرنده داخلی">{letter.targetUnit?.name}</Info>
                </>
              ) : (
                <>
                  <Info label="نام گیرنده">{letter.recipientName}</Info>
                  <Info label="سمت گیرنده">{letter.recipientTitle}</Info>
                  <Info label="سازمان گیرنده">{letter.recipientOrg}</Info>
                  <Info label="فرستنده داخلی">{letter.sourceUnit?.name}</Info>
                </>
              )}
            </div>
            {letter.recipients?.length > 0 ? (
              <div className="letters-chips">
                {letter.recipients.map((r) => (
                  <span key={r.id} className={`letters-chip letters-chip--${r.kind}`}>
                    <span className="letters-chip__kind">{RECIPIENT_KIND_LABEL[r.kind] || r.kind}</span>
                    {r.userName || r.unit?.name || '—'}
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          {letter.summary ? (
            <section className="letters-section">
              <h2 className="letters-section__title">خلاصه</h2>
              <p className="letters-text">{letter.summary}</p>
            </section>
          ) : null}

          <section className="letters-section">
            <h2 className="letters-section__title">متن نامه</h2>
            {letter.body ? <div className="letters-bodytext">{letter.body}</div> : <Empty>متنی برای این نامه ثبت نشده است.</Empty>}
          </section>

          {letter.inReplyTo || (letter.replies && letter.replies.length > 0) ? (
            <section className="letters-section">
              <h2 className="letters-section__title">نامه‌های مرتبط</h2>
              {letter.inReplyTo ? (
                <p className="letters-related">
                  <Icon name="chat" size={14} /> در پاسخ به:{' '}
                  <Link href={`/dashboard/admin/letters/${letter.inReplyTo.id}`}>{letter.inReplyTo.subject}</Link>
                  {letter.inReplyTo.registerNo ? ` (شماره ثبت ${faDigits(letter.inReplyTo.registerNo)})` : ''}
                </p>
              ) : null}
              {letter.replies?.map((r) => (
                <p className="letters-related" key={r.id}>
                  <Icon name="chat" size={14} /> پاسخ:{' '}
                  <Link href={`/dashboard/admin/letters/${r.id}`}>{r.subject}</Link>
                  <span className="letters-related__meta">{STATUS_LABEL[r.status] || r.status} • {faDate(r.createdAt)}</span>
                </p>
              ))}
            </section>
          ) : null}

          <section className="letters-section">
            <div className="letters-section__head">
              <h2 className="letters-section__title">پیوست‌ها ({faDigits(counts.attachments)})</h2>
            </div>
            {letter.attachments?.length > 0 ? (
              <div className="letters-rows">
                {letter.attachments.map((a) => (
                  <div className="letters-file" key={a.id}>
                    <Icon name="fileText" size={16} />
                    <a href={`/api/admin/letters/attachments/${a.id}`} target="_blank" rel="noopener noreferrer" className="letters-file__name">
                      {a.name}
                    </a>
                    <span className="letters-file__meta">{faSize(a.size)} • {a.uploadedByName || '—'} • {faDate(a.createdAt)}</span>
                    {letter.status !== 'archived' ? (
                      <button type="button" className="btn btn--outline btn--sm" onClick={() => deleteAttachment(a.id)} disabled={busy === `att-${a.id}`} aria-label="حذف پیوست">
                        <Icon name="trash" size={13} />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <Empty>پیوستی ثبت نشده است.</Empty>
            )}
            {letter.status !== 'archived' ? (
              <form className="letters-upload" onSubmit={uploadAttachment} key={fileInputKey}>
                <input type="file" className="form-input" name="file" />
                <button type="submit" className="btn btn--outline btn--sm" disabled={uploading}>
                  <Icon name={uploading ? 'clock' : 'plus'} size={14} /> {uploading ? 'در حال بارگذاری…' : 'بارگذاری پیوست'}
                </button>
                <span className="form-hint">حداکثر ۱۵ مگابایت؛ pdf، تصویر، word، excel، powerpoint، متن یا zip</span>
              </form>
            ) : null}
          </section>
        </div>
      ) : null}

      {tab === 'workflow' ? (
        <div className="letters-detail__body">
          <section className="letters-section">
            <h2 className="letters-section__title">امضاکنندگان و پاراف‌ها</h2>
            {letter.signatures?.length > 0 ? (
              <div className="letters-rows">
                {letter.signatures.map((s) => {
                  const mine = s.userId === viewer.id && s.status === 'pending';
                  return (
                    <div className="letters-card" key={s.id}>
                      <div className="letters-card__head">
                        <strong>{s.userName || '—'}</strong>
                        {s.title ? <span className="letters-card__meta">{s.title}</span> : null}
                        <span className="letters-tag letters-tag--muted">{SIGN_ROLE_LABEL[s.role] || s.role}</span>
                        <span className={`letters-tag letters-tag--${s.status === 'signed' ? 'green' : s.status === 'rejected' ? 'red' : 'gold'}`}>
                          {SIGN_STATUS_LABEL[s.status] || s.status}
                        </span>
                        {s.signedAt ? <span className="letters-card__meta">{faDate(s.signedAt)}</span> : null}
                      </div>
                      {s.comment ? <p className="letters-text">{s.comment}</p> : null}
                      {mine && !isClosed ? (
                        <div className="letters-card__actions">
                          <input
                            className="form-input"
                            placeholder="نظر / علت رد (اختیاری)"
                            value={comments[`sig:${s.id}`] || ''}
                            onChange={(e) => setComments((c) => ({ ...c, [`sig:${s.id}`]: e.target.value }))}
                          />
                          <button type="button" className="btn btn--gold btn--sm" onClick={() => actSignature(s, 'sign')} disabled={busy === `sig-${s.id}`}>
                            <Icon name="check" size={14} /> امضا می‌کنم
                          </button>
                          <button type="button" className="btn btn--danger btn--sm" onClick={() => actSignature(s, 'reject')} disabled={busy === `sig-${s.id}`}>
                            <Icon name="xCircle" size={14} /> رد
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty>امضاکننده‌ای تعیین نشده است.</Empty>
            )}

            {canEdit && !isClosed ? (
              <form className="letters-inline" onSubmit={addSigner}>
                <select className="form-input" value={signerId} onChange={(e) => setSignerId(e.target.value)}>
                  <option value="">— افزودن امضاکننده —</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.title ? ` — ${s.title}` : ''}</option>)}
                </select>
                <input className="form-input" placeholder="سمت (اختیاری)" value={signerTitle} onChange={(e) => setSignerTitle(e.target.value)} />
                <select className="form-input" value={signerRole} onChange={(e) => setSignerRole(e.target.value)}>
                  {SIGN_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                </select>
                <button type="submit" className="btn btn--outline btn--sm" disabled={busy === 'signer-add'}>
                  <Icon name="plus" size={14} /> افزودن
                </button>
              </form>
            ) : null}
          </section>

          <section className="letters-section">
            <h2 className="letters-section__title">گردش کار</h2>
            {letter.workflowSteps?.length > 0 ? (
              <div className="letters-rows">
                {letter.workflowSteps.map((st, i) => {
                  const canActStep = st.status === 'active' && (viewer.isFullManager || st.userId === viewer.id || (st.unitId && viewer.myActiveWorkflow));
                  return (
                    <div className="letters-card" key={st.id}>
                      <div className="letters-card__head">
                        <span className="letters-row__num">{faDigits(i + 1)}</span>
                        <strong>{st.title || WORKFLOW_ACTION_LABEL[st.action] || 'مرحله'}</strong>
                        <span className="letters-tag letters-tag--blue">{WORKFLOW_ACTION_LABEL[st.action] || st.action}</span>
                        <span className="letters-card__meta">{st.userName || st.unit?.name || '—'}</span>
                        <span className={`letters-tag letters-tag--${st.status === 'done' ? 'green' : st.status === 'rejected' ? 'red' : st.status === 'active' ? 'gold' : 'muted'}`}>
                          {WORKFLOW_STATUS_LABEL[st.status] || st.status}
                        </span>
                        {st.actedAt ? <span className="letters-card__meta">{faDate(st.actedAt)}</span> : null}
                      </div>
                      {st.comment ? <p className="letters-text">{st.comment}</p> : null}
                      {canActStep && !isClosed ? (
                        <div className="letters-card__actions">
                          <input
                            className="form-input"
                            placeholder="نظر / توضیح اقدام (اختیاری)"
                            value={comments[`step:${st.id}`] || ''}
                            onChange={(e) => setComments((c) => ({ ...c, [`step:${st.id}`]: e.target.value }))}
                          />
                          <button type="button" className="btn btn--gold btn--sm" onClick={() => actStep(st, 'done')} disabled={busy === `step-${st.id}`}>
                            <Icon name="check" size={14} /> انجام شد
                          </button>
                          <button type="button" className="btn btn--danger btn--sm" onClick={() => actStep(st, 'rejected')} disabled={busy === `step-${st.id}`}>
                            <Icon name="xCircle" size={14} /> رد
                          </button>
                        </div>
                      ) : null}
                      {canEdit && !isClosed && st.status !== 'done' ? (
                        <div className="letters-card__actions">
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => deleteStep(st)} disabled={busy === `step-del-${st.id}`}>
                            <Icon name="trash" size={13} /> حذف مرحله
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty>مرحله‌ای برای گردش کار تعریف نشده است.</Empty>
            )}

            {canEdit && !isClosed ? (
              <form className="letters-inline letters-inline--wrap" onSubmit={submitStep}>
                <input className="form-input" placeholder="عنوان مرحله" value={stepTitle} onChange={(e) => setStepTitle(e.target.value)} />
                <select className="form-input" value={stepAction} onChange={(e) => setStepAction(e.target.value)}>
                  {WORKFLOW_ACTIONS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
                </select>
                <select className="form-input" value={stepTarget} onChange={(e) => { setStepTarget(e.target.value); setStepId(''); }}>
                  <option value="user">کارمند</option>
                  <option value="unit">واحد سازمانی</option>
                </select>
                <select className="form-input" value={stepId} onChange={(e) => setStepId(e.target.value)}>
                  <option value="">— مسئول مرحله —</option>
                  {stepTarget === 'unit'
                    ? units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)
                    : staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <input className="form-input" placeholder="توضیح (اختیاری)" value={stepComment} onChange={(e) => setStepComment(e.target.value)} />
                <button type="submit" className="btn btn--outline btn--sm" disabled={busy === 'step-add'}>
                  <Icon name="plus" size={14} /> افزودن مرحله
                </button>
              </form>
            ) : null}
          </section>
        </div>
      ) : null}

      {tab === 'referrals' ? (
        <div className="letters-detail__body">
          {!isClosed ? (
            <section className="letters-section">
              <h2 className="letters-section__title">ارجاع جدید</h2>
              <form className="letters-form" onSubmit={submitReferral}>
                <div className="letters-grid letters-grid--4">
                  <div className="form-group">
                    <label className="form-label">نوع مقصد</label>
                    <select className="form-input" value={refTarget} onChange={(e) => { setRefTarget(e.target.value); setRefId(''); }}>
                      <option value="user">کارمند</option>
                      <option value="unit">واحد سازمانی</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">مقصد ارجاع</label>
                    <select className="form-input" value={refId} onChange={(e) => setRefId(e.target.value)}>
                      <option value="">— انتخاب کنید —</option>
                      {refTargets.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">فوریت</label>
                    <select className="form-input" value={refPriority} onChange={(e) => setRefPriority(e.target.value)}>
                      {PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">مهلت</label>
                    <ShamsiDateField value={refDue} onChange={setRefDue} label="مهلت ارجاع" />
                  </div>
                </div>
                <div className="letters-grid letters-grid--2">
                  <div className="form-group">
                    <label className="form-label">شرح ارجاع</label>
                    <input className="form-input" value={refNote} onChange={(e) => setRefNote(e.target.value)} placeholder="مثلاً: جهت بررسی و اقدام لازم" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">دستور / بند دستور</label>
                    <input className="form-input" value={refInstruction} onChange={(e) => setRefInstruction(e.target.value)} placeholder="اختیاری" />
                  </div>
                </div>
                <button type="submit" className="btn btn--gold btn--sm" disabled={busy === 'ref-add'}>
                  <Icon name="arrowLeft" size={14} /> ثبت ارجاع
                </button>
              </form>
            </section>
          ) : null}

          <section className="letters-section">
            <h2 className="letters-section__title">ارجاع‌های ثبت‌شده</h2>
            {letter.referrals?.length > 0 ? (
              <div className="letters-rows">
                {letter.referrals.map((r) => {
                  const open = REF_OPEN.includes(r.status);
                  const isRecipient = r.toUserId === viewer.id;
                  const canUpdate = open && (isRecipient || viewer.isFullManager || (r.toUnitId && viewer.myOpenReferral));
                  const over = open && r.dueDate && r.dueDate < todayKey;
                  return (
                    <div className="letters-card" key={r.id}>
                      <div className="letters-card__head">
                        <strong>{r.fromUserName || '—'}</strong>
                        <Icon name="arrowLeft" size={13} />
                        <strong>{r.toUserName || r.toUnit?.name || '—'}</strong>
                        <span className={`letters-tag letters-tag--${r.status === 'done' ? 'green' : r.status === 'canceled' || r.status === 'returned' ? 'muted' : 'gold'}`}>
                          {REFERRAL_STATUS_LABEL[r.status] || r.status}
                        </span>
                        {r.priority !== 'normal' ? <span className="letters-tag letters-tag--red">{PRIORITY_LABEL[r.priority]}</span> : null}
                        <span className="letters-card__meta">ارجاع: {faDate(r.createdAt)}</span>
                        {r.dueDate ? (
                          <span className={`letters-card__meta${over ? ' letters-item__due--over' : ''}`}>مهلت: {formatShamsi(r.dueDate)}</span>
                        ) : null}
                      </div>
                      {r.note ? <p className="letters-text">{r.note}</p> : null}
                      {r.instruction ? <p className="letters-text letters-text--muted">دستور: {r.instruction}</p> : null}
                      {r.result ? <p className="letters-text letters-text--box">نتیجه: {r.result}</p> : null}

                      {canUpdate ? (
                        <div className="letters-card__actions letters-card__actions--wrap">
                          <select
                            className="form-input"
                            value=""
                            onChange={(e) => { if (e.target.value) patchReferral(r, { status: e.target.value }); }}
                          >
                            <option value="">— تغییر وضعیت ارجاع —</option>
                            {REFERRAL_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                          </select>
                          <input
                            className="form-input"
                            placeholder="متن نتیجه / گزارش اقدام"
                            value={comments[`refres:${r.id}`] || ''}
                            onChange={(e) => setComments((c) => ({ ...c, [`refres:${r.id}`]: e.target.value }))}
                          />
                          <button
                            type="button"
                            className="btn btn--gold btn--sm"
                            disabled={busy === `ref-${r.id}`}
                            onClick={() => {
                              const patch = { result: comments[`refres:${r.id}`] || '' };
                              patchReferral(r, patch);
                            }}
                          >
                            <Icon name="check" size={14} /> ثبت نتیجه
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty>هنوز ارجاعی برای این نامه ثبت نشده است.</Empty>
            )}
          </section>
        </div>
      ) : null}

      {tab === 'followups' ? (
        <div className="letters-detail__body">
          {!isClosed ? (
            <section className="letters-section">
              <h2 className="letters-section__title">پیگیری جدید</h2>
              <form className="letters-form" onSubmit={submitFollowup}>
                <div className="letters-grid letters-grid--3">
                  <div className="form-group">
                    <label className="form-label">عنوان پیگیری</label>
                    <input className="form-input" value={fuTitle} onChange={(e) => setFuTitle(e.target.value)} placeholder="مثلاً: پیگیری پاسخ دستگاه" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">مهلت پیگیری</label>
                    <ShamsiDateField value={fuDue} onChange={setFuDue} label="مهلت پیگیری" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">مسئول پیگیری</label>
                    <select className="form-input" value={fuUser} onChange={(e) => setFuUser(e.target.value)}>
                      <option value="">— خودم —</option>
                      {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">توضیح</label>
                  <input className="form-input" value={fuNote} onChange={(e) => setFuNote(e.target.value)} placeholder="اختیاری" />
                </div>
                <button type="submit" className="btn btn--gold btn--sm" disabled={busy === 'fu-add'}>
                  <Icon name="plus" size={14} /> ثبت پیگیری
                </button>
              </form>
            </section>
          ) : null}

          <section className="letters-section">
            <h2 className="letters-section__title">پیگیری‌ها</h2>
            {letter.followups?.length > 0 ? (
              <div className="letters-rows">
                {letter.followups.map((f) => {
                  const over = !f.done && f.dueDate && f.dueDate < todayKey;
                  return (
                    <div className={`letters-card${f.done ? ' is-done' : ''}`} key={f.id}>
                      <div className="letters-card__head">
                        <label className="letters-check">
                          <input
                            type="checkbox"
                            checked={Boolean(f.done)}
                            disabled={busy === `fu-${f.id}`}
                            onChange={(e) => patchFollowup(f, { done: e.target.checked })}
                          />
                          <span>{f.title || 'پیگیری نامه'}</span>
                        </label>
                        {f.userName ? <span className="letters-card__meta">مسئول: {f.userName}</span> : null}
                        {f.dueDate ? (
                          <span className={`letters-card__meta${over ? ' letters-item__due--over' : ''}`}>مهلت: {formatShamsi(f.dueDate)}</span>
                        ) : null}
                        {f.done ? <span className="letters-tag letters-tag--green">انجام شد</span> : null}
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => deleteFollowup(f)} disabled={busy === `fu-del-${f.id}`} aria-label="حذف پیگیری">
                          <Icon name="trash" size={13} />
                        </button>
                      </div>
                      {f.note ? <p className="letters-text">{f.note}</p> : null}
                      <span className="letters-card__meta">ثبت: {f.createdByName || '—'} • {faDate(f.createdAt)}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty>پیگیری‌ای ثبت نشده است.</Empty>
            )}
          </section>
        </div>
      ) : null}

      {tab === 'notes' ? (
        <div className="letters-detail__body">
          <section className="letters-section">
            <h2 className="letters-section__title">یادداشت داخلی جدید</h2>
            <form className="letters-form" onSubmit={submitNote}>
              <div className="form-group">
                <textarea
                  className="form-input"
                  rows={4}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="یادداشت داخلی برای همکاران (به طرف مکاتبه نمایش داده نمی‌شود)"
                  maxLength={4000}
                />
              </div>
              <button type="submit" className="btn btn--gold btn--sm" disabled={busy === 'note-add'}>
                <Icon name="plus" size={14} /> ثبت یادداشت
              </button>
            </form>
          </section>

          <section className="letters-section">
            <h2 className="letters-section__title">یادداشت‌ها</h2>
            {letter.notes?.length > 0 ? (
              <div className="letters-rows">
                {letter.notes.map((n) => (
                  <div className="letters-card" key={n.id}>
                    <div className="letters-card__head">
                      <strong>{n.userName || '—'}</strong>
                      <span className="letters-card__meta">{faDate(n.createdAt)}</span>
                      {(viewer.isFullManager || n.userId === viewer.id) ? (
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => deleteNote(n)} disabled={busy === `note-del-${n.id}`} aria-label="حذف یادداشت">
                          <Icon name="trash" size={13} />
                        </button>
                      ) : null}
                    </div>
                    <p className="letters-text">{n.body}</p>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>یادداشتی ثبت نشده است.</Empty>
            )}
          </section>
        </div>
      ) : null}

      {tab === 'events' ? (
        <div className="letters-detail__body">
          <section className="letters-section">
            <h2 className="letters-section__title">تاریخچهٔ گردش نامه</h2>
            {letter.events?.length > 0 ? (
              <div className="letters-timeline">
                {letter.events.map((ev) => (
                  <div className="letters-event" key={ev.id}>
                    <span className="letters-event__time">{faDate(ev.createdAt)}</span>
                    <span className="letters-tag letters-tag--muted">{EVENT_TYPE_LABEL[ev.type] || ev.type}</span>
                    <span className="letters-event__msg">{ev.message}</span>
                    {ev.userName ? <span className="letters-event__who">{ev.userName}</span> : null}
                  </div>
                ))}
              </div>
            ) : (
              <Empty>رویدادی ثبت نشده است.</Empty>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
