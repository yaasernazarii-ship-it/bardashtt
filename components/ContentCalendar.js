'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import ShamsiDateField from './ShamsiDateField';
import {
  PLATFORMS,
  PLATFORM_LABEL,
  PLATFORM_COLOR,
  ITEM_FORMATS,
  FORMAT_LABEL,
  PILLARS,
  PILLAR_LABEL,
  ITEM_STATUSES,
  ITEM_STATUS_LABEL,
  ITEM_STATUS_TONE,
  GOAL_CATEGORIES,
  GOAL_CATEGORY_LABEL,
  GOAL_PERIODS,
  GOAL_PERIOD_LABEL,
  GOAL_PRIORITIES,
  GOAL_PRIORITY_LABEL,
  MISSION_KINDS,
  MISSION_KIND_LABEL,
  MISSION_STATUSES,
  MISSION_STATUS_LABEL,
  MISSION_STATUS_TONE,
  MISSION_PRIORITIES,
  MISSION_PRIORITY_LABEL,
  MISSION_PRIORITY_TONE,
} from '@/lib/contentCalendar';
import {
  SHAMSI_MONTHS,
  faDigits,
  formatShamsi,
  formatShamsiShort,
  tehranDateKey,
} from '@/lib/letters';

const WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
const PRIORITY_TONE = { high: 'wine', medium: 'gold', low: 'green' };

// ───────────────────────────── ابزار تاریخ ─────────────────────────────

const jPartsFmt = new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric' });

function toJalali(date) {
  const o = {};
  for (const p of jPartsFmt.formatToParts(date)) if (p.type !== 'literal') o[p.type] = parseInt(p.value, 10);
  return { jy: o.year, jm: o.month, jd: o.day };
}
function noon(date) { const x = new Date(date); x.setHours(12, 0, 0, 0); return x; }
function addDays(date, n) { const x = noon(date); x.setDate(x.getDate() + n); return x; }
function isoKey(date) { return new Intl.DateTimeFormat('en-CA').format(noon(date)); }

function buildMonth(viewDate) {
  const ref = noon(viewDate);
  const { jy, jm, jd } = toJalali(ref);
  const first = addDays(ref, -(jd - 1));
  const days = [];
  let cur = first;
  for (let i = 0; i < 40; i += 1) {
    const j = toJalali(cur);
    if (j.jm !== jm || j.jy !== jy) break;
    days.push({ date: cur, jd: j.jd, iso: isoKey(cur) });
    cur = addDays(cur, 1);
  }
  const last = days[days.length - 1] || { date: first, iso: isoKey(first) };
  const monthName = SHAMSI_MONTHS[Math.max(0, Math.min(11, jm - 1))] || '';
  return {
    jy,
    jm,
    days,
    startCol: (first.getDay() + 1) % 7, // شنبه = ۰
    firstDate: first,
    firstIso: isoKey(first),
    lastIso: last.iso,
    lastDate: last.date,
    title: `${monthName} ${faDigits(jy)}`,
  };
}

function shamsiFromTimestamp(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return formatShamsi(tehranDateKey(d));
}

function useEscape(onClose) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
}

// ───────────────────────────── انتخاب مسئول ─────────────────────────────

function OwnerPicker({ staff, ownerId, ownerName, onChange }) {
  const sel = ownerId ? ownerId : (ownerName ? '__custom' : '');
  const known = staff.some((s) => s.id === ownerId);
  return (
    <div className="ccal-owner">
      <select
        className="form-input"
        value={sel}
        onChange={(e) => {
          const v = e.target.value;
          if (v === '__custom') onChange({ ownerId: '', ownerName: ownerName || '' });
          else onChange({ ownerId: v, ownerName: '' });
        }}
      >
        <option value="">بدون مسئول</option>
        {ownerId && !known ? <option value={ownerId}>{ownerName || 'مسئول فعلی'}</option> : null}
        {staff.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}{s.title ? ` — ${s.title}` : ''}
          </option>
        ))}
        <option value="__custom">شخص دیگر (نام دستی)</option>
      </select>
      {sel === '__custom' ? (
        <input
          className="form-input"
          value={ownerName}
          onChange={(e) => onChange({ ownerId: '', ownerName: e.target.value })}
          placeholder="نام و نام خانوادگی مسئول"
          maxLength={120}
        />
      ) : null}
    </div>
  );
}

// ───────────────────────────── مودال محتوا ─────────────────────────────

function ItemModal({ item, presetDate, today, goals, staff, onClose, onDone }) {
  const editing = !!item;
  const [form, setForm] = useState(() => ({
    title: item?.title || '',
    platform: item?.platform || 'instagram',
    format: item?.format || 'post',
    pillar: item?.pillar || '',
    status: item?.status || 'idea',
    scheduledDate: item?.scheduledDate || presetDate || today || '',
    scheduledTime: item?.scheduledTime || '',
    notes: item?.notes || '',
    goalId: item?.goalId || '',
    ownerId: item?.ownerId || '',
    ownerName: item?.ownerId ? '' : (item?.ownerName || ''),
  }));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  useEscape(onClose);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const formatOptions = useMemo(() => {
    const list = ITEM_FORMATS.filter((x) => x.platforms.includes(form.platform));
    if (form.format && !list.some((x) => x.key === form.format)) {
      const cur = ITEM_FORMATS.find((x) => x.key === form.format);
      if (cur) return [...list, cur];
    }
    return list.length ? list : ITEM_FORMATS;
  }, [form.platform, form.format]);

  const changePlatform = (platform) => {
    setForm((f) => {
      const allowed = ITEM_FORMATS.filter((x) => x.platforms.includes(platform)).map((x) => x.key);
      const format = allowed.includes(f.format) ? f.format : (allowed[0] || 'post');
      return { ...f, platform, format };
    });
  };

  const ownerSel = form.ownerId ? form.ownerId : (form.ownerName ? '__custom' : '');

  const submit = async (e) => {
    e.preventDefault();
    if (saving || deleting) return;
    const title = form.title.trim();
    if (!title) { setError('عنوان محتوا را بنویسید.'); return; }
    if (!form.scheduledDate) { setError('تاریخ انتشار را انتخاب کنید.'); return; }
    setSaving(true);
    setError('');
    const payload = {
      title,
      platform: form.platform,
      format: form.format,
      pillar: form.pillar || '',
      status: form.status,
      scheduledDate: form.scheduledDate,
      scheduledTime: form.scheduledTime || '',
      notes: form.notes || '',
      goalId: form.goalId || '',
      ownerId: form.ownerId || '',
      ownerName: ownerSel === '__custom' ? (form.ownerName || '').trim() : '',
    };
    try {
      const res = await fetch(editing ? `/api/admin/content-calendar/items/${item.id}` : '/api/admin/content-calendar/items', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json?.ok) throw new Error(json?.error || 'خطا در ذخیره‌سازی محتوا');
      onDone(
        editing
          ? `محتوا «${title}» به‌روزرسانی شد.`
          : `محتوا «${title}» به تقویم ${formatShamsi(form.scheduledDate)} اضافه شد.`,
      );
    } catch (err) {
      setError(err?.message || 'خطا در ذخیره‌سازی محتوا');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editing || deleting || saving) return;
    if (!window.confirm(`محتوا «${item.title}» از تقویم حذف شود؟`)) return;
    setDeleting(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/content-calendar/items/${item.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json?.ok) throw new Error(json?.error || 'خطا در حذف محتوا');
      onDone(`محتوا «${item.title}» حذف شد.`);
    } catch (err) {
      setError(err?.message || 'خطا در حذف محتوا');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="ccal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? 'ویرایش محتوای تقویم' : 'افزودن محتوای جدید'}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ccal-modal">
        <div className="ccal-modal__head">
          <h3 className="ccal-modal__title">
            <Icon name="calendar" size={18} /> {editing ? 'ویرایش محتوا' : 'افزودن محتوای جدید'}
          </h3>
          <button type="button" className="ccal-modal__x" onClick={onClose} aria-label="بستن">
            <Icon name="close" size={18} />
          </button>
        </div>

        {error ? <p className="form-error">{error}</p> : null}

        <form className="ccal-form" onSubmit={submit}>
          <label className="ccal-field">
            <span className="form-label">عنوان محتوا <span className="ccal-req">*</span></span>
            <input
              className="form-input"
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
              placeholder="مثلاً: معرفی دوره بازیگری زمستان"
              maxLength={200}
              autoFocus
            />
          </label>

          <div className="ccal-form__row ccal-form__row--3">
            <label className="ccal-field">
              <span className="form-label">پلتفرم</span>
              <select className="form-input" value={form.platform} onChange={(e) => changePlatform(e.target.value)}>
                {PLATFORMS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>
            <label className="ccal-field">
              <span className="form-label">قالب محتوا</span>
              <select className="form-input" value={form.format} onChange={(e) => set({ format: e.target.value })}>
                {formatOptions.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            </label>
            <label className="ccal-field">
              <span className="form-label">وضعیت</span>
              <select className="form-input" value={form.status} onChange={(e) => set({ status: e.target.value })}>
                {ITEM_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
          </div>

          <div className="ccal-form__row ccal-form__row--3">
            <div className="ccal-field">
              <span className="form-label">تاریخ انتشار <span className="ccal-req">*</span></span>
              <ShamsiDateField value={form.scheduledDate} onChange={(v) => set({ scheduledDate: v })} label="انتخاب تاریخ انتشار" />
            </div>
            <label className="ccal-field">
              <span className="form-label">ساعت انتشار</span>
              <input
                className="form-input"
                type="time"
                value={form.scheduledTime}
                onChange={(e) => set({ scheduledTime: e.target.value })}
              />
            </label>
            <label className="ccal-field">
              <span className="form-label">ستون محتوایی</span>
              <select className="form-input" value={form.pillar} onChange={(e) => set({ pillar: e.target.value })}>
                <option value="">بدون ستون</option>
                {PILLARS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>
          </div>

          <div className="ccal-form__row ccal-form__row--2">
            <label className="ccal-field">
              <span className="form-label">هدف مرتبط</span>
              <select className="form-input" value={form.goalId} onChange={(e) => set({ goalId: e.target.value })}>
                <option value="">بدون هدف</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>{g.done ? '✓ ' : ''}{g.title}</option>
                ))}
              </select>
            </label>
            <div className="ccal-field">
              <span className="form-label">مسئول تولید / انتشار</span>
              <OwnerPicker
                staff={staff}
                ownerId={form.ownerId}
                ownerName={form.ownerName}
                onChange={(patch) => set(patch)}
              />
            </div>
          </div>

          <label className="ccal-field">
            <span className="form-label">یادداشت و جزئیات</span>
            <textarea
              className="form-input ccal-textarea"
              value={form.notes}
              onChange={(e) => set({ notes: e.target.value })}
              rows={3}
              placeholder="متن، کپشن، هشتگ‌ها، لینک یا نکته‌های تولید…"
              maxLength={3000}
            />
          </label>

          <div className="ccal-form__actions">
            <button type="submit" className="btn btn--gold btn--sm" disabled={saving || deleting}>
              {saving ? 'در حال ذخیره…' : (editing ? 'ذخیرهٔ تغییرات' : 'افزودن به تقویم')}
            </button>
            <button type="button" className="btn btn--outline btn--sm" onClick={onClose} disabled={saving || deleting}>
              انصراف
            </button>
            {editing ? (
              <button type="button" className="btn btn--ghost btn--sm ccal-form__del" onClick={remove} disabled={saving || deleting}>
                <Icon name="trash" size={14} /> {deleting ? 'در حال حذف…' : 'حذف محتوا'}
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}

// ───────────────────────────── مودال هدف ─────────────────────────────

function GoalModal({ goal, staff, onClose, onDone }) {
  const editing = !!goal?.id;
  const [form, setForm] = useState(() => ({
    title: goal?.title || '',
    mission: goal?.mission || '',
    responsibilities: goal?.responsibilities || '',
    category: goal?.category || '',
    period: goal?.period || 'ongoing',
    priority: goal?.priority || 'medium',
    metric: goal?.metric || '',
    targetValue: goal?.targetValue || '',
    dueDate: goal?.dueDate || '',
    ownerId: goal?.ownerId || '',
    ownerName: goal?.ownerId ? '' : (goal?.ownerName || ''),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEscape(onClose);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const ownerSel = form.ownerId ? form.ownerId : (form.ownerName ? '__custom' : '');

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const title = form.title.trim();
    if (!title) { setError('عنوان هدف را بنویسید.'); return; }
    setSaving(true);
    setError('');
    const payload = {
      title,
      mission: form.mission || '',
      responsibilities: form.responsibilities || '',
      category: form.category || '',
      period: form.period,
      priority: form.priority,
      metric: form.metric || '',
      targetValue: form.targetValue || '',
      dueDate: form.dueDate || '',
      ownerId: form.ownerId || '',
      ownerName: ownerSel === '__custom' ? (form.ownerName || '').trim() : '',
    };
    try {
      const res = await fetch(editing ? `/api/admin/content-calendar/goals/${goal.id}` : '/api/admin/content-calendar/goals', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json?.ok) throw new Error(json?.error || 'خطا در ذخیره‌سازی هدف');
      onDone(editing ? `هدف «${title}» به‌روزرسانی شد.` : `هدف «${title}» ایجاد شد.`);
    } catch (err) {
      setError(err?.message || 'خطا در ذخیره‌سازی هدف');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="ccal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? 'ویرایش هدف' : 'افزودن هدف جدید'}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ccal-modal">
        <div className="ccal-modal__head">
          <h3 className="ccal-modal__title">
            <Icon name="flag" size={18} /> {editing ? 'ویرایش هدف' : 'افزودن هدف جدید'}
          </h3>
          <button type="button" className="ccal-modal__x" onClick={onClose} aria-label="بستن">
            <Icon name="close" size={18} />
          </button>
        </div>

        {error ? <p className="form-error">{error}</p> : null}

        <form className="ccal-form" onSubmit={submit}>
          <label className="ccal-field">
            <span className="form-label">عنوان هدف <span className="ccal-req">*</span></span>
            <input
              className="form-input"
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
              placeholder="مثلاً: رساندن فالوور اینستاگرام به ۲۰ هزار نفر تا پایان بهار"
              maxLength={200}
              autoFocus
            />
          </label>

          <div className="ccal-form__row ccal-form__row--3">
            <label className="ccal-field">
              <span className="form-label">دسته‌بندی</span>
              <select className="form-input" value={form.category} onChange={(e) => set({ category: e.target.value })}>
                <option value="">بدون دسته</option>
                {GOAL_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </label>
            <label className="ccal-field">
              <span className="form-label">بازهٔ زمانی</span>
              <select className="form-input" value={form.period} onChange={(e) => set({ period: e.target.value })}>
                {GOAL_PERIODS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>
            <label className="ccal-field">
              <span className="form-label">اولویت</span>
              <select className="form-input" value={form.priority} onChange={(e) => set({ priority: e.target.value })}>
                {GOAL_PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>
          </div>

          <div className="ccal-form__row ccal-form__row--2">
            <div className="ccal-field">
              <span className="form-label">مسئول هدف (کیست؟)</span>
              <OwnerPicker
                staff={staff}
                ownerId={form.ownerId}
                ownerName={form.ownerName}
                onChange={(patch) => set(patch)}
              />
            </div>
            <div className="ccal-field">
              <span className="form-label">مهلت رسیدن به هدف</span>
              <ShamsiDateField value={form.dueDate} onChange={(v) => set({ dueDate: v })} label="بدون مهلت مشخص" />
            </div>
          </div>

          <div className="ccal-form__row ccal-form__row--2">
            <label className="ccal-field">
              <span className="form-label">شاخص سنجش</span>
              <input
                className="form-input"
                value={form.metric}
                onChange={(e) => set({ metric: e.target.value })}
                placeholder="مثلاً: نرخ تعامل یا تعداد فالوور"
                maxLength={240}
              />
            </label>
            <label className="ccal-field">
              <span className="form-label">مقدار هدف</span>
              <input
                className="form-input"
                value={form.targetValue}
                onChange={(e) => set({ targetValue: e.target.value })}
                placeholder="مثلاً: ۲۰٬۰۰۰ فالوور"
                maxLength={240}
              />
            </label>
          </div>

          <label className="ccal-field">
            <span className="form-label">مأموریت هدف</span>
            <textarea
              className="form-input ccal-textarea"
              value={form.mission}
              onChange={(e) => set({ mission: e.target.value })}
              rows={2}
              placeholder="چرا این هدف را دنبال می‌کنیم و نتیجهٔ آن چه تأثیری دارد؟"
              maxLength={2000}
            />
          </label>

          <label className="ccal-field">
            <span className="form-label">مسئولیت‌ها</span>
            <textarea
              className="form-input ccal-textarea"
              value={form.responsibilities}
              onChange={(e) => set({ responsibilities: e.target.value })}
              rows={3}
              placeholder="هر مسئولیت را در یک خط بنویسید؛ مثلاً: تولید ۸ ریلز در ماه — تدوین و انتشار استوری روزانه"
              maxLength={3000}
            />
          </label>

          <div className="ccal-form__actions">
            <button type="submit" className="btn btn--gold btn--sm" disabled={saving}>
              {saving ? 'در حال ذخیره…' : (editing ? 'ذخیرهٔ تغییرات' : 'ایجاد هدف')}
            </button>
            <button type="button" className="btn btn--outline btn--sm" onClick={onClose} disabled={saving}>
              انصراف
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ───────────────────────────── مودال مأموریت / یادداشت ─────────────────────────────

function MissionModal({ mission, today, staff, onClose, onDone }) {
  const editing = !!mission?.id;
  const [form, setForm] = useState(() => ({
    kind: mission?.kind || 'mission',
    title: mission?.title || '',
    description: mission?.description || '',
    status: mission?.status || 'open',
    priority: mission?.priority || 'medium',
    dueDate: mission?.dueDate || '',
    assigneeId: mission?.assigneeId || '',
    assigneeName: mission?.assigneeId ? '' : (mission?.assigneeName || ''),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEscape(onClose);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const ownerSel = form.assigneeId ? form.assigneeId : (form.assigneeName ? '__custom' : '');
  const isMission = form.kind === 'mission';

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const title = form.title.trim();
    if (!title) { setError('عنوان مأموریت یا یادداشت را بنویسید.'); return; }
    setSaving(true);
    setError('');
    const payload = {
      kind: form.kind,
      title,
      description: form.description || '',
      status: form.status,
      priority: form.priority,
      dueDate: form.dueDate || '',
      assigneeId: form.assigneeId || '',
      assigneeName: ownerSel === '__custom' ? (form.assigneeName || '').trim() : '',
    };
    try {
      const res = await fetch(editing ? `/api/admin/content-calendar/missions/${mission.id}` : '/api/admin/content-calendar/missions', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json?.ok) throw new Error(json?.error || 'خطا در ذخیره‌سازی مأموریت');
      const noun = form.kind === 'note' ? 'یادداشت' : 'مأموریت';
      onDone(editing ? `${noun} «${title}» به‌روزرسانی شد.` : `${noun} «${title}» ثبت شد.`);
    } catch (err) {
      setError(err?.message || 'خطا در ذخیره‌سازی مأموریت');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="ccal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? 'ویرایش مأموریت یا یادداشت' : 'افزودن مأموریت یا یادداشت'}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ccal-modal">
        <div className="ccal-modal__head">
          <h3 className="ccal-modal__title">
            <Icon name="clipboard" size={18} /> {editing ? 'ویرایش مأموریت یا یادداشت' : 'افزودن مأموریت یا یادداشت'}
          </h3>
          <button type="button" className="ccal-modal__x" onClick={onClose} aria-label="بستن">
            <Icon name="close" size={18} />
          </button>
        </div>

        {error ? <p className="form-error">{error}</p> : null}

        <form className="ccal-form" onSubmit={submit}>
          <div className="ccal-seg ccal-seg--kind" role="group" aria-label="نوع مورد">
            {MISSION_KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                className={`ccal-seg__btn${form.kind === k.key ? ' is-active' : ''}`}
                onClick={() => set({ kind: k.key })}
              >
                {k.label}
              </button>
            ))}
          </div>

          <label className="ccal-field">
            <span className="form-label">{isMission ? 'عنوان مأموریت' : 'عنوان یادداشت'} <span className="ccal-req">*</span></span>
            <input
              className="form-input"
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
              placeholder={isMission ? 'مثلاً: تهیهٔ گزارش عملکرد ماهانهٔ اینستاگرام' : 'مثلاً: هماهنگی با تیم تدوین برای ریلز هفتهٔ آینده'}
              maxLength={200}
              autoFocus
            />
          </label>

          <div className="ccal-form__row ccal-form__row--2">
            <div className="ccal-field">
              <span className="form-label">{isMission ? 'مأمور کارمند (به چه کسی سپرده شود؟)' : 'مسئول پیگیری (اختیاری)'}</span>
              <OwnerPicker
                staff={staff}
                ownerId={form.assigneeId}
                ownerName={form.assigneeName}
                onChange={(patch) => set({
                  assigneeId: patch.ownerId || '',
                  assigneeName: patch.ownerId ? '' : (patch.ownerName || ''),
                })}
              />
            </div>
            <div className="ccal-field">
              <span className="form-label">مهلت انجام</span>
              <ShamsiDateField value={form.dueDate} onChange={(v) => set({ dueDate: v })} label="بدون مهلت مشخص" />
            </div>
          </div>

          <div className="ccal-form__row ccal-form__row--2">
            <label className="ccal-field">
              <span className="form-label">وضعیت</span>
              <select className="form-input" value={form.status} onChange={(e) => set({ status: e.target.value })}>
                {MISSION_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
            <label className="ccal-field">
              <span className="form-label">اولویت</span>
              <select className="form-input" value={form.priority} onChange={(e) => set({ priority: e.target.value })}>
                {MISSION_PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>
          </div>

          <label className="ccal-field">
            <span className="form-label">{isMission ? 'شرح مأموریت' : 'متن یادداشت'}</span>
            <textarea
              className="form-input ccal-textarea"
              value={form.description}
              onChange={(e) => set({ description: e.target.value })}
              rows={3}
              placeholder={isMission ? 'جزئیات کار، خروجی مورد انتظار و نکته‌های اجرایی را بنویسید…' : 'یادداشت را بنویسید…'}
              maxLength={3000}
            />
          </label>

          <div className="ccal-form__actions">
            <button type="submit" className="btn btn--gold btn--sm" disabled={saving}>
              {saving ? 'در حال ذخیره…' : (editing ? 'ذخیرهٔ تغییرات' : (isMission ? 'ثبت مأموریت' : 'ثبت یادداشت'))}
            </button>
            <button type="button" className="btn btn--outline btn--sm" onClick={onClose} disabled={saving}>
              انصراف
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ───────────────────────────── کامپوننت اصلی ─────────────────────────────

export default function ContentCalendar() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('calendar');
  const [viewDate, setViewDate] = useState(() => noon(new Date()));
  const [filters, setFilters] = useState({ platform: '', status: '', pillar: '', goalId: '', q: '' });
  const [goalFilter, setGoalFilter] = useState('all');
  const [missionFilter, setMissionFilter] = useState({ kind: 'all', status: 'all', assignee: '', q: '' });
  const [itemModal, setItemModal] = useState(null);
  const [goalModal, setGoalModal] = useState(null);
  const [missionModal, setMissionModal] = useState(null);
  const [togglingId, setTogglingId] = useState('');
  const [missionBusyId, setMissionBusyId] = useState('');
  const noticeTimer = useRef(null);

  const flash = useCallback((msg) => {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 5000);
  }, []);

  useEffect(() => () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); }, []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/admin/content-calendar', { cache: 'no-store' });
      const json = await res.json();
      if (!json?.ok) throw new Error(json?.error || 'خطا در دریافت تقویم محتوا');
      setData(json);
      setError('');
    } catch (e) {
      setError(e?.message || 'خطا در دریافت تقویم محتوا');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const todayKey = data?.today || tehranDateKey();
  const allItems = data?.items || [];
  const goals = data?.goals || [];
  const missions = data?.missions || [];
  const staff = data?.staff || [];
  const stats = data?.stats || {};

  const month = useMemo(() => buildMonth(viewDate), [viewDate]);

  const filteredItems = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return allItems.filter((it) => {
      if (filters.platform && it.platform !== filters.platform) return false;
      if (filters.status && it.status !== filters.status) return false;
      if (filters.pillar && it.pillar !== filters.pillar) return false;
      if (filters.goalId && it.goalId !== filters.goalId) return false;
      if (q) {
        const hay = `${it.title || ''} ${it.notes || ''} ${it.ownerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, filters]);

  const byDay = useMemo(() => {
    const map = {};
    for (const it of filteredItems) {
      (map[it.scheduledDate] = map[it.scheduledDate] || []).push(it);
    }
    return map;
  }, [filteredItems]);

  const monthItems = useMemo(
    () => filteredItems.filter((it) => it.scheduledDate >= month.firstIso && it.scheduledDate <= month.lastIso),
    [filteredItems, month],
  );

  const monthHasAny = useMemo(
    () => allItems.some((it) => it.scheduledDate >= month.firstIso && it.scheduledDate <= month.lastIso),
    [allItems, month],
  );

  const goalItemCounts = useMemo(() => {
    const map = {};
    for (const it of allItems) {
      if (!it.goalId) continue;
      const c = (map[it.goalId] = map[it.goalId] || { total: 0, published: 0 });
      c.total += 1;
      if (it.status === 'published') c.published += 1;
    }
    return map;
  }, [allItems]);

  const visibleGoals = useMemo(() => {
    if (goalFilter === 'open') return goals.filter((g) => !g.done);
    if (goalFilter === 'done') return goals.filter((g) => g.done);
    return goals;
  }, [goals, goalFilter]);

  const visibleMissions = useMemo(() => {
    const q = missionFilter.q.trim().toLowerCase();
    return missions.filter((m) => {
      if (missionFilter.kind !== 'all' && m.kind !== missionFilter.kind) return false;
      if (missionFilter.status !== 'all' && m.status !== missionFilter.status) return false;
      if (missionFilter.assignee && m.assigneeId !== missionFilter.assignee) return false;
      if (q) {
        const hay = `${m.title || ''} ${m.description || ''} ${m.assigneeName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [missions, missionFilter]);

  const missionsPct = stats.missionsTotal ? Math.round((stats.missionsDone / stats.missionsTotal) * 100) : 0;

  const hasFilters = !!(filters.platform || filters.status || filters.pillar || filters.goalId || filters.q.trim());
  const clearFilters = () => setFilters({ platform: '', status: '', pillar: '', goalId: '', q: '' });

  const goalsPct = stats.goalsTotal ? Math.round((stats.goalsDone / stats.goalsTotal) * 100) : 0;

  const goPrev = () => setViewDate(addDays(month.firstDate, -1));
  const goNext = () => setViewDate(addDays(month.lastDate, 1));
  const goToday = () => setViewDate(noon(new Date(`${todayKey}T12:00:00`)));

  const openNewItem = (dateIso) => {
    const inMonth = todayKey >= month.firstIso && todayKey <= month.lastIso;
    setItemModal({ presetDate: dateIso || (inMonth ? todayKey : month.firstIso) });
  };

  const handleItemDone = async (msg) => {
    setItemModal(null);
    flash(msg);
    await load({ silent: true });
  };

  const handleGoalDone = async (msg) => {
    setGoalModal(null);
    flash(msg);
    await load({ silent: true });
  };

  const handleMissionDone = async (msg) => {
    setMissionModal(null);
    flash(msg);
    await load({ silent: true });
  };

  const toggleMissionDone = async (mission) => {
    if (missionBusyId) return;
    setMissionBusyId(mission.id);
    setError('');
    const nextStatus = mission.status === 'done' ? 'open' : 'done';
    try {
      const res = await fetch(`/api/admin/content-calendar/missions/${mission.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!json?.ok) throw new Error(json?.error || 'خطا در تغییر وضعیت مأموریت');
      flash(nextStatus === 'done'
        ? `${mission.kind === 'note' ? 'یادداشت' : 'مأموریت'} «${mission.title}» انجام شد ✓`
        : `وضعیت «${mission.title}» به «در انتظار شروع» برگشت.`);
      await load({ silent: true });
    } catch (e) {
      setError(e?.message || 'خطا در تغییر وضعیت مأموریت');
    } finally {
      setMissionBusyId('');
    }
  };

  const deleteMission = async (mission) => {
    const noun = mission.kind === 'note' ? 'یادداشت' : 'مأموریت';
    if (!window.confirm(`${noun} «${mission.title}» حذف شود؟`)) return;
    setError('');
    try {
      const res = await fetch(`/api/admin/content-calendar/missions/${mission.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json?.ok) throw new Error(json?.error || `خطا در حذف ${noun}`);
      flash(`${noun} «${mission.title}» حذف شد.`);
      await load({ silent: true });
    } catch (e) {
      setError(e?.message || 'خطا در حذف مأموریت');
    }
  };

  const toggleGoal = async (goal) => {
    if (togglingId) return;
    setTogglingId(goal.id);
    setError('');
    try {
      const res = await fetch(`/api/admin/content-calendar/goals/${goal.id}/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: !goal.done }),
      });
      const json = await res.json();
      if (!json?.ok) throw new Error(json?.error || 'خطا در تغییر وضعیت هدف');
      flash(json.goal?.done ? `هدف «${goal.title}» تیک خورد ✓` : `تیک هدف «${goal.title}» برداشته شد.`);
      await load({ silent: true });
    } catch (e) {
      setError(e?.message || 'خطا در تغییر وضعیت هدف');
    } finally {
      setTogglingId('');
    }
  };

  const deleteGoal = async (goal) => {
    if (!window.confirm(`هدف «${goal.title}» حذف شود؟ محتواهای متصل به آن حذف نمی‌شوند و فقط اتصالشان قطع می‌شود.`)) return;
    setError('');
    try {
      const res = await fetch(`/api/admin/content-calendar/goals/${goal.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json?.ok) throw new Error(json?.error || 'خطا در حذف هدف');
      flash(`هدف «${goal.title}» حذف شد.`);
      await load({ silent: true });
    } catch (e) {
      setError(e?.message || 'خطا در حذف هدف');
    }
  };

  return (
    <div className="ccal">
      <section className="ccal-hero">
        <img className="ccal-hero__img" src="/images/content-calendar-cover.jpg" alt="تقویم تولید محتوای شبکه‌های اجتماعی" />
        <div className="ccal-hero__body">
          <span className="ccal-hero__eyebrow">پلنر محتوا</span>
          <h2 className="ccal-hero__title">تقویم جامع تولید محتوای شبکه‌های اجتماعی</h2>
          <p className="ccal-hero__sub">
            ایده‌ها را تاریخ‌گذاری کن، مسئول هر محتوا را مشخص کن و هدف‌ها را با تیک «محقق شد» ببند.
          </p>
        </div>
      </section>

      {error ? <p className="form-error ccal-error">{error}</p> : null}
      {notice ? (
        <div className="ccal-notice" role="status">
          <Icon name="checkMark" size={16} /> {notice}
        </div>
      ) : null}

      {loading && !data ? (
        <p className="ccal-loading">در حال بارگذاری تقویم محتوا…</p>
      ) : (
        <>
          <div className="ccal-stats">
            <div className="ccal-stat">
              <span className="ccal-stat__value">{faDigits(stats.goalsDone ?? 0)} / {faDigits(stats.goalsTotal ?? 0)}</span>
              <span className="ccal-stat__label">اهداف محقق‌شده</span>
            </div>
            <div className="ccal-stat ccal-stat--gold">
              <span className="ccal-stat__value">{faDigits(stats.goalsOpen ?? 0)}</span>
              <span className="ccal-stat__label">اهداف در جریان</span>
            </div>
            <div className="ccal-stat">
              <span className="ccal-stat__value">{faDigits(stats.itemsTotal ?? 0)}</span>
              <span className="ccal-stat__label">کل محتواهای برنامه‌ریزی‌شده</span>
            </div>
            <div className="ccal-stat ccal-stat--green">
              <span className="ccal-stat__value">{faDigits(stats.published ?? 0)}</span>
              <span className="ccal-stat__label">منتشرشده</span>
            </div>
            <div className="ccal-stat ccal-stat--gold">
              <span className="ccal-stat__value">{faDigits(stats.upcoming ?? 0)}</span>
              <span className="ccal-stat__label">انتشار پیش رو</span>
            </div>
            <div className={`ccal-stat${stats.overdue ? ' ccal-stat--wine' : ''}`}>
              <span className="ccal-stat__value">{faDigits(stats.overdue ?? 0)}</span>
              <span className="ccal-stat__label">عقب‌افتاده</span>
            </div>
          </div>

          <div className="ccal-tabs" role="tablist" aria-label="بخش‌های تقویم محتوا">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'calendar'}
              className={`ccal-tab${tab === 'calendar' ? ' is-active' : ''}`}
              onClick={() => setTab('calendar')}
            >
              <Icon name="calendar" size={16} /> تقویم محتوا
              <span className="ccal-tab__count">{faDigits(stats.itemsTotal ?? 0)}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'goals'}
              className={`ccal-tab${tab === 'goals' ? ' is-active' : ''}`}
              onClick={() => setTab('goals')}
            >
              <Icon name="flag" size={16} /> اهداف و مأموریت‌ها
              <span className="ccal-tab__count">{faDigits(stats.goalsTotal ?? 0)}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'missions'}
              className={`ccal-tab${tab === 'missions' ? ' is-active' : ''}`}
              onClick={() => setTab('missions')}
            >
              <Icon name="clipboard" size={16} /> ماموریت ها و یاداشت ها
              <span className="ccal-tab__count">{faDigits(stats.missionsTotal ?? 0)}</span>
            </button>
          </div>

          {tab === 'calendar' ? (
            <section className="ccal-panel">
              <div className="ccal-toolbar">
                <div className="ccal-monthnav">
                  <button type="button" className="ccal-monthnav__btn" onClick={goPrev} aria-label="ماه قبل" title="ماه قبل">‹</button>
                  <strong className="ccal-monthnav__title">{month.title}</strong>
                  <button type="button" className="ccal-monthnav__btn" onClick={goNext} aria-label="ماه بعد" title="ماه بعد">›</button>
                  <button type="button" className="btn btn--outline btn--sm" onClick={goToday}>امروز</button>
                </div>

                <div className="ccal-toolbar__group">
                  <input
                    className="form-input ccal-filter ccal-filter--search"
                    type="search"
                    placeholder="جستجو در عنوان، یادداشت و مسئول…"
                    value={filters.q}
                    onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
                    aria-label="جستجو در محتوا"
                  />
                  <select
                    className="form-input ccal-filter"
                    value={filters.platform}
                    onChange={(e) => setFilters((f) => ({ ...f, platform: e.target.value }))}
                    aria-label="فیلتر پلتفرم"
                  >
                    <option value="">همهٔ پلتفرم‌ها</option>
                    {PLATFORMS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                  </select>
                  <select
                    className="form-input ccal-filter"
                    value={filters.status}
                    onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
                    aria-label="فیلتر وضعیت"
                  >
                    <option value="">همهٔ وضعیت‌ها</option>
                    {ITEM_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                  <select
                    className="form-input ccal-filter"
                    value={filters.pillar}
                    onChange={(e) => setFilters((f) => ({ ...f, pillar: e.target.value }))}
                    aria-label="فیلتر ستون محتوایی"
                  >
                    <option value="">همهٔ ستون‌ها</option>
                    {PILLARS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                  </select>
                  <select
                    className="form-input ccal-filter"
                    value={filters.goalId}
                    onChange={(e) => setFilters((f) => ({ ...f, goalId: e.target.value }))}
                    aria-label="فیلتر هدف"
                  >
                    <option value="">همهٔ اهداف</option>
                    {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
                  </select>
                  {hasFilters ? (
                    <button type="button" className="btn btn--ghost btn--sm" onClick={clearFilters}>حذف فیلترها</button>
                  ) : null}
                  <button type="button" className="btn btn--gold btn--sm" onClick={() => openNewItem()}>
                    <Icon name="plus" size={15} /> افزودن محتوا
                  </button>
                </div>
              </div>

              <div className="ccal-gridwrap">
                <div className="ccal-grid">
                  {WEEKDAYS.map((w) => <div key={w} className="ccal-wd">{w}</div>)}
                  {Array.from({ length: month.startCol }, (_, i) => <div key={`blank-${i}`} className="ccal-blank" />)}
                  {month.days.map((day) => {
                    const dayItems = byDay[day.iso] || [];
                    const isToday = day.iso === todayKey;
                    const isFriday = day.date.getDay() === 5;
                    return (
                      <div
                        key={day.iso}
                        className={`ccal-day${isToday ? ' is-today' : ''}${isFriday ? ' is-holiday' : ''}`}
                      >
                        <div className="ccal-day__head">
                          <span className="ccal-day__num">{faDigits(day.jd)}</span>
                          <button
                            type="button"
                            className="ccal-day__add"
                            onClick={() => openNewItem(day.iso)}
                            aria-label={`افزودن محتوا در ${formatShamsi(day.iso)}`}
                            title="افزودن محتوا در این روز"
                          >
                            <Icon name="plus" size={14} />
                          </button>
                        </div>
                        <div className="ccal-day__list">
                          {dayItems.map((it) => (
                            <button
                              key={it.id}
                              type="button"
                              className={`ccal-chip ccal-chip--${it.status}`}
                              onClick={() => setItemModal({ item: it })}
                              title={`${it.title} — ${PLATFORM_LABEL[it.platform] || ''} / ${FORMAT_LABEL[it.format] || ''} — ${ITEM_STATUS_LABEL[it.status] || ''}`}
                              style={{ borderInlineStartColor: PLATFORM_COLOR[it.platform] || '#9CA3AF' }}
                            >
                              <span className="ccal-chip__dot" style={{ background: PLATFORM_COLOR[it.platform] || '#9CA3AF' }} />
                              {it.scheduledTime ? <span className="ccal-chip__time">{faDigits(it.scheduledTime)}</span> : null}
                              <span className="ccal-chip__title">{it.title}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="ccal-legend">
                {PLATFORMS.map((p) => (
                  <span key={p.key} className="ccal-legend__item">
                    <i className="ccal-legend__dot" style={{ background: p.color }} /> {p.label}
                  </span>
                ))}
                <span className="ccal-legend__hint">روی «+» هر روز بزن تا محتوای جدید اضافه شود؛ روی هر محتوا بزن تا ویرایش شود.</span>
              </div>

              {monthItems.length ? (
                <div className="ccal-monthlist">
                  <div className="ccal-monthlist__head">
                    <strong>برنامهٔ {month.title}</strong>
                    <span className="ccal-monthlist__count">{faDigits(monthItems.length)} محتوا</span>
                  </div>
                  <div className="ccal-rows">
                    {monthItems.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        className="ccal-row"
                        onClick={() => setItemModal({ item: it })}
                      >
                        <span className="ccal-row__date">
                          {formatShamsiShort(it.scheduledDate)}{it.scheduledTime ? ` — ${faDigits(it.scheduledTime)}` : ''}
                        </span>
                        <span className="ccal-row__dot" style={{ background: PLATFORM_COLOR[it.platform] || '#9CA3AF' }} />
                        <span className="ccal-row__title">{it.title}</span>
                        <span className="ccal-row__meta">{PLATFORM_LABEL[it.platform] || it.platform} · {FORMAT_LABEL[it.format] || it.format}</span>
                        <span className={`tag tag--${ITEM_STATUS_TONE[it.status] || 'dark'}`}>{ITEM_STATUS_LABEL[it.status] || it.status}</span>
                        {it.ownerName ? (
                          <span className="ccal-row__owner"><Icon name="user" size={13} /> {it.ownerName}</span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="ccal-empty">
                  <p>{monthHasAny ? 'با این فیلترها محتوایی در این ماه نیست.' : `در ${month.title} هنوز محتوایی برنامه‌ریزی نشده.`}</p>
                  <button type="button" className="btn btn--gold btn--sm" onClick={() => openNewItem()}>
                    <Icon name="plus" size={15} /> افزودن اولین محتوای این ماه
                  </button>
                </div>
              )}
            </section>
          ) : tab === 'goals' ? (
            <section className="ccal-panel">
              <div className="ccal-progress">
                <div className="ccal-progress__top">
                  <strong>پیشرفت اهداف</strong>
                  <span>{faDigits(stats.goalsDone ?? 0)} از {faDigits(stats.goalsTotal ?? 0)} هدف محقق شده</span>
                </div>
                <div className="ccal-progress__bar" role="progressbar" aria-valuenow={goalsPct} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${goalsPct}%` }} />
                </div>
              </div>

              <div className="ccal-toolbar">
                <div className="ccal-seg" role="group" aria-label="فیلتر اهداف">
                  {[
                    { key: 'all', label: 'همه' },
                    { key: 'open', label: 'در جریان' },
                    { key: 'done', label: 'محقق‌شده' },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className={`ccal-seg__btn${goalFilter === f.key ? ' is-active' : ''}`}
                      onClick={() => setGoalFilter(f.key)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="ccal-toolbar__group">
                  <button type="button" className="btn btn--gold btn--sm" onClick={() => setGoalModal({})}>
                    <Icon name="plus" size={15} /> افزودن هدف
                  </button>
                </div>
              </div>

              {visibleGoals.length ? (
                <div className="ccal-goals">
                  {visibleGoals.map((g) => {
                    const counts = goalItemCounts[g.id] || { total: 0, published: 0 };
                    return (
                      <article key={g.id} className={`ccal-goal${g.done ? ' is-done' : ''}`}>
                        <div className="ccal-goal__top">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={!!g.done}
                            aria-label={g.done ? 'برداشتن تیک تحقق هدف' : 'تیک زدن هدف به‌عنوان محقق‌شده'}
                            className={`ccal-tick${g.done ? ' is-on' : ''}`}
                            disabled={togglingId === g.id}
                            onClick={() => toggleGoal(g)}
                          >
                            {g.done ? <Icon name="check" size={16} /> : null}
                          </button>
                          <div className="ccal-goal__headings">
                            <h3 className="ccal-goal__title">{g.title}</h3>
                            <div className="ccal-goal__tags">
                              {g.category ? <span className="tag tag--dark">{GOAL_CATEGORY_LABEL[g.category] || g.category}</span> : null}
                              <span className={`tag tag--${PRIORITY_TONE[g.priority] || 'gold'}`}>
                                اولویت {GOAL_PRIORITY_LABEL[g.priority] || g.priority}
                              </span>
                              <span className="tag">{GOAL_PERIOD_LABEL[g.period] || g.period}</span>
                              {g.dueDate ? <span className="tag">مهلت: {formatShamsi(g.dueDate)}</span> : null}
                            </div>
                          </div>
                        </div>

                        {g.done ? (
                          <div className="ccal-goal__done">
                            <Icon name="checkMark" size={15} /> هدف محقق شد
                            {g.doneAt ? ` — ${shamsiFromTimestamp(g.doneAt)}` : ''}
                            {g.doneByName ? ` — تیک توسط ${g.doneByName}` : ''}
                          </div>
                        ) : null}

                        <div className="ccal-goal__owner">
                          <Icon name="user" size={14} />
                          <span className="ccal-goal__label">مسئول:</span>
                          <strong>{g.ownerName || 'مشخص نشده'}</strong>
                        </div>

                        {g.mission ? (
                          <div className="ccal-goal__block">
                            <span className="ccal-goal__label">مأموریت</span>
                            <p className="ccal-goal__text">{g.mission}</p>
                          </div>
                        ) : null}

                        {g.responsibilities ? (
                          <div className="ccal-goal__block">
                            <span className="ccal-goal__label">مسئولیت‌ها</span>
                            <p className="ccal-goal__text">{g.responsibilities}</p>
                          </div>
                        ) : null}

                        {g.metric || g.targetValue ? (
                          <div className="ccal-goal__block">
                            <span className="ccal-goal__label">شاخص سنجش</span>
                            <p className="ccal-goal__text">
                              {[g.metric, g.targetValue ? `هدف: ${g.targetValue}` : ''].filter(Boolean).join(' — ')}
                            </p>
                          </div>
                        ) : null}

                        <div className="ccal-goal__foot">
                          <span className="ccal-goal__linkcount">
                            <Icon name="calendar" size={14} />
                            {counts.total
                              ? `${faDigits(counts.total)} محتوای متصل — ${faDigits(counts.published)} منتشرشده`
                              : 'هنوز محتوایی به این هدف متصل نشده'}
                          </span>
                          <div className="ccal-goal__actions">
                            <button type="button" className="btn btn--outline btn--sm" onClick={() => setGoalModal({ goal: g })}>
                              <Icon name="edit" size={14} /> ویرایش
                            </button>
                            <button type="button" className="btn btn--ghost btn--sm" onClick={() => deleteGoal(g)}>
                              <Icon name="trash" size={14} /> حذف
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="ccal-empty">
                  <p>
                    {goals.length
                      ? 'هدفی با این فیلتر پیدا نشد.'
                      : 'هنوز هدفی ثبت نشده. اهداف را با مأموریت، مسئولیت‌ها و مسئول مشخص کن تا بعد با یک تیک، تحققشان را ثبت کنی.'}
                  </p>
                  {!goals.length ? (
                    <button type="button" className="btn btn--gold btn--sm" onClick={() => setGoalModal({})}>
                      <Icon name="plus" size={15} /> افزودن اولین هدف
                    </button>
                  ) : null}
                </div>
              )}
            </section>
          ) : (
            <section className="ccal-panel">
              <div className="ccal-progress">
                <div className="ccal-progress__top">
                  <strong>پیشرفت مأموریت‌ها</strong>
                  <span>{faDigits(stats.missionsDone ?? 0)} از {faDigits(stats.missionsTotal ?? 0)} مورد انجام شده</span>
                </div>
                <div className="ccal-progress__bar" role="progressbar" aria-valuenow={missionsPct} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${missionsPct}%` }} />
                </div>
              </div>

              <div className="ccal-toolbar">
                <div className="ccal-seg" role="group" aria-label="فیلتر نوع">
                  {[{ key: 'all', label: 'همه' }, ...MISSION_KINDS].map((k) => (
                    <button
                      key={k.key}
                      type="button"
                      className={`ccal-seg__btn${missionFilter.kind === k.key ? ' is-active' : ''}`}
                      onClick={() => setMissionFilter((f) => ({ ...f, kind: k.key }))}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
                <div className="ccal-toolbar__group">
                  <input
                    className="form-input ccal-filter ccal-filter--search"
                    type="search"
                    placeholder="جستجو در عنوان، شرح و مسئول…"
                    value={missionFilter.q}
                    onChange={(e) => setMissionFilter((f) => ({ ...f, q: e.target.value }))}
                    aria-label="جستجو در مأموریت‌ها و یادداشت‌ها"
                  />
                  <select
                    className="form-input ccal-filter"
                    value={missionFilter.status}
                    onChange={(e) => setMissionFilter((f) => ({ ...f, status: e.target.value }))}
                    aria-label="فیلتر وضعیت"
                  >
                    <option value="all">همهٔ وضعیت‌ها</option>
                    {MISSION_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                  <select
                    className="form-input ccal-filter"
                    value={missionFilter.assignee}
                    onChange={(e) => setMissionFilter((f) => ({ ...f, assignee: e.target.value }))}
                    aria-label="فیلتر کارمند"
                  >
                    <option value="">همهٔ کارمندان</option>
                    {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <button type="button" className="btn btn--gold btn--sm" onClick={() => setMissionModal({})}>
                    <Icon name="plus" size={15} /> افزودن مأموریت / یادداشت
                  </button>
                </div>
              </div>

              {visibleMissions.length ? (
                <div className="ccal-goals">
                  {visibleMissions.map((m) => {
                    const isNote = m.kind === 'note';
                    const isDone = m.status === 'done';
                    return (
                      <article key={m.id} className={`ccal-goal ccal-mission${isDone ? ' is-done' : ''}`}>
                        <div className="ccal-goal__top">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isDone}
                            aria-label={isDone ? 'برگرداندن وضعیت به در انتظار شروع' : 'علامت‌گذاری به‌عنوان انجام‌شده'}
                            className={`ccal-tick${isDone ? ' is-on' : ''}`}
                            disabled={missionBusyId === m.id}
                            onClick={() => toggleMissionDone(m)}
                          >
                            {isDone ? <Icon name="check" size={16} /> : null}
                          </button>
                          <div className="ccal-goal__headings">
                            <h3 className="ccal-goal__title">
                              <span className="tag tag--dark">{MISSION_KIND_LABEL[m.kind] || m.kind}</span>{' '}
                              {m.title}
                            </h3>
                            <div className="ccal-goal__tags">
                              <span className={`tag tag--${MISSION_STATUS_TONE[m.status] || 'dark'}`}>
                                {MISSION_STATUS_LABEL[m.status] || m.status}
                              </span>
                              <span className={`tag tag--${MISSION_PRIORITY_TONE[m.priority] || 'gold'}`}>
                                اولویت {MISSION_PRIORITY_LABEL[m.priority] || m.priority}
                              </span>
                              {m.dueDate ? <span className="tag">مهلت: {formatShamsi(m.dueDate)}</span> : null}
                            </div>
                          </div>
                        </div>

                        {isDone ? (
                          <div className="ccal-goal__done">
                            <Icon name="checkMark" size={15} /> انجام شد
                            {m.doneAt ? ` — ${shamsiFromTimestamp(m.doneAt)}` : ''}
                            {m.doneByName ? ` — توسط ${m.doneByName}` : ''}
                          </div>
                        ) : null}

                        <div className="ccal-goal__owner">
                          <Icon name="user" size={14} />
                          <span className="ccal-goal__label">{isNote ? 'مسئول پیگیری:' : 'مأمور کارمند:'}</span>
                          <strong>{m.assigneeName || 'مشخص نشده'}</strong>
                        </div>

                        {m.description ? (
                          <div className="ccal-goal__block">
                            <span className="ccal-goal__label">{isNote ? 'متن یادداشت' : 'شرح مأموریت'}</span>
                            <p className="ccal-goal__text">{m.description}</p>
                          </div>
                        ) : null}

                        <div className="ccal-goal__foot">
                          <span className="ccal-goal__linkcount">
                            <Icon name="clock" size={14} />
                            {m.createdAt ? `ثبت‌شده در ${shamsiFromTimestamp(m.createdAt)}` : ''}
                          </span>
                          <div className="ccal-goal__actions">
                            <button type="button" className="btn btn--outline btn--sm" onClick={() => setMissionModal({ mission: m })}>
                              <Icon name="edit" size={14} /> ویرایش
                            </button>
                            <button type="button" className="btn btn--ghost btn--sm" onClick={() => deleteMission(m)}>
                              <Icon name="trash" size={14} /> حذف
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="ccal-empty">
                  <p>
                    {missions.length
                      ? 'موردی با این فیلتر پیدا نشد.'
                      : 'هنوز مأموریت یا یادداشتی ثبت نشده. اینجا مأموریت هر کارمند را مشخص کن یا یادداشت‌های کنار کار را ثبت کن.'}
                  </p>
                  {!missions.length ? (
                    <button type="button" className="btn btn--gold btn--sm" onClick={() => setMissionModal({})}>
                      <Icon name="plus" size={15} /> افزودن اولین مأموریت
                    </button>
                  ) : null}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {itemModal ? (
        <ItemModal
          item={itemModal.item || null}
          presetDate={itemModal.presetDate || ''}
          today={todayKey}
          goals={goals}
          staff={staff}
          onClose={() => setItemModal(null)}
          onDone={handleItemDone}
        />
      ) : null}

      {goalModal ? (
        <GoalModal
          goal={goalModal.goal || null}
          staff={staff}
          onClose={() => setGoalModal(null)}
          onDone={handleGoalDone}
        />
      ) : null}

      {missionModal ? (
        <MissionModal
          mission={missionModal.mission || null}
          today={todayKey}
          staff={staff}
          onClose={() => setMissionModal(null)}
          onDone={handleMissionDone}
        />
      ) : null}
    </div>
  );
}
