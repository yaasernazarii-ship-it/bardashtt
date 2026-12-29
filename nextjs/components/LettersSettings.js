'use client';

import { useCallback, useEffect, useState } from 'react';
import Icon from './Icon';
import {
  KIND_LABEL,
  LETTER_KINDS,
  DOC_TYPES,
  DOC_TYPE_LABEL,
  COUNTERPARTY_TYPES,
  COUNTERPARTY_TYPE_LABEL,
  LETTER_UNIT_ROLES,
  TEMPLATE_VARIABLES,
  faDigits,
} from '@/lib/letters';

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

const TABS = [
  { key: 'units', label: 'واحدهای سازمانی و دبیرخانه' },
  { key: 'counterparties', label: 'طرف‌های مکاتبه' },
  { key: 'templates', label: 'قالب‌های نامه' },
];

function EmptyForm({ unitId }) {
  return { name: '', code: '', description: '', parentId: '', headUserId: '', phone: '', email: '', isSecretariat: false, active: true, sortOrder: 0 };
}

export default function LettersSettings() {
  const [tab, setTab] = useState('units');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [staff, setStaff] = useState([]);
  const [units, setUnits] = useState([]);
  const [canManageUnits, setCanManageUnits] = useState(false);
  const [unitError, setUnitError] = useState('');

  const [cps, setCps] = useState([]);
  const [canManageCps, setCanManageCps] = useState(false);
  const [cpError, setCpError] = useState('');

  const [templates, setTemplates] = useState([]);
  const [canManageTemplates, setCanManageTemplates] = useState(false);
  const [tplError, setTplError] = useState('');

  // unit form
  const [uEditing, setUEditing] = useState(null);
  const [uForm, setUForm] = useState(() => EmptyForm({}));
  const [uMembers, setUMembers] = useState([]);
  const [uMemberUser, setUMemberUser] = useState('');
  const [uMemberRole, setUMemberRole] = useState('member');

  // counterparty form
  const [cEditing, setCEditing] = useState(null);
  const [cForm, setCForm] = useState({
    name: '', type: 'organization', nationalId: '', phone: '', email: '', address: '',
    postalCode: '', representative: '', contactTitle: '', notes: '', active: true,
  });

  // template form
  const [tEditing, setTEditing] = useState(null);
  const [tForm, setTForm] = useState({
    name: '', kind: 'outgoing', docType: 'letter', subject: '', body: '', letterhead: '',
    signerTitle: '', variables: '', active: true, sortOrder: 0,
  });
  const [tcUnit, setTcUnit] = useState('');

  const flash = (msg) => { setError(''); setNotice(msg); };
  const fail = (err, msg) => { setNotice(''); setError(err?.message || msg || 'عملیات ناموفق بود.'); };

  const reloadUnits = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/letters/units');
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        setUnits(json.items || []);
        setCanManageUnits(!!json.canManage);
      } else {
        setUnitError(json?.error || 'بارگذاری واحدها ناموفق بود.');
      }
    } catch {
      setUnitError('بارگذاری واحدها ناموفق بود.');
    }
  }, []);

  const reloadCps = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/letters/counterparties');
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        setCps(json.items || []);
        setCanManageCps(!!json.canManage);
      } else {
        setCpError(json?.error || 'بارگذاری طرف‌های مکاتبه ناموفق بود.');
      }
    } catch {
      setCpError('بارگذاری طرف‌های مکاتبه ناموفق بود.');
    }
  }, []);

  const reloadTemplates = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/letters/templates');
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        setTemplates(json.items || []);
        setCanManageTemplates(!!json.canManage);
      } else {
        setTplError(json?.error || 'بارگذاری قالب‌ها ناموفق بود.');
      }
    } catch {
      setTplError('بارگذاری قالب‌ها ناموفق بود.');
    }
  }, []);

  useEffect(() => {
    reloadUnits();
    reloadCps();
    reloadTemplates();
    fetch('/api/admin/letters/staff')
      .then((r) => r.json())
      .then((j) => { if (j?.ok) setStaff(j.items || []); })
      .catch(() => {});
  }, [reloadUnits, reloadCps, reloadTemplates]);

  const staffName = (id) => staff.find((s) => s.id === id)?.name || '';

  // ---------- واحد سازمانی ----------
  const startNewUnit = () => {
    setUEditing('new');
    setUForm(EmptyForm({}));
    setUMembers([]);
    setUMemberUser('');
    setUMemberRole('member');
    setError('');
  };

  const startEditUnit = (u) => {
    setUEditing(u.id);
    setUForm({
      name: u.name || '',
      code: u.code || '',
      description: u.description || '',
      parentId: u.parentId || '',
      headUserId: u.headUserId || '',
      phone: u.phone || '',
      email: u.email || '',
      isSecretariat: !!u.isSecretariat,
      active: u.active !== false,
      sortOrder: u.sortOrder || 0,
    });
    setUMembers((u.members || []).map((m) => ({ userId: m.userId, role: m.role || 'member', userName: m.userName || '' })));
    setUMemberUser('');
    setUMemberRole('member');
    setError('');
  };

  const cancelUnit = () => { setUEditing(null); setError(''); };

  const addUnitMember = () => {
    if (!uMemberUser) return;
    if (uMembers.some((m) => m.userId === uMemberUser)) return;
    setUMembers((list) => [...list, { userId: uMemberUser, role: uMemberRole, userName: staffName(uMemberUser) }]);
    setUMemberUser('');
  };

  const saveUnit = async (e) => {
    e.preventDefault();
    if (!uForm.name.trim()) { setError('نام واحد را وارد کنید.'); return; }
    setBusy('unit-save');
    setError('');
    setNotice('');
    try {
      const payload = {
        name: uForm.name,
        code: uForm.code,
        description: uForm.description,
        parentId: uForm.parentId || null,
        headUserId: uForm.headUserId || null,
        phone: uForm.phone,
        email: uForm.email,
        isSecretariat: !!uForm.isSecretariat,
        active: uForm.active !== false,
        sortOrder: Number(uForm.sortOrder) || 0,
        members: uMembers.map((m) => ({ userId: m.userId, role: m.role })),
      };
      if (uEditing === 'new') await api('/api/admin/letters/units', 'POST', payload);
      else await api(`/api/admin/letters/units/${uEditing}`, 'PATCH', payload);
      await reloadUnits();
      setUEditing(null);
      flash(uEditing === 'new' ? 'واحد سازمانی ایجاد شد.' : 'واحد سازمانی به‌روزرسانی شد.');
    } catch (err) {
      fail(err, 'ذخیرهٔ واحد ناموفق بود.');
    } finally {
      setBusy('');
    }
  };

  const deleteUnit = async (u) => {
    if (!window.confirm(`واحد «${u.name}» حذف شود؟`)) return;
    setBusy(`unit-del-${u.id}`);
    setError('');
    setNotice('');
    try {
      await api(`/api/admin/letters/units/${u.id}`, 'DELETE');
      await reloadUnits();
      flash('واحد سازمانی حذف شد.');
    } catch (err) {
      fail(err, 'حذف واحد ناموفق بود.');
    } finally {
      setBusy('');
    }
  };

  // ---------- طرف مکاتبه ----------
  const startNewCp = () => {
    setCEditing('new');
    setCForm({ name: '', type: 'organization', nationalId: '', phone: '', email: '', address: '', postalCode: '', representative: '', contactTitle: '', notes: '', active: true });
    setError('');
  };

  const startEditCp = (c) => {
    setCEditing(c.id);
    setCForm({
      name: c.name || '',
      type: c.type || 'organization',
      nationalId: c.nationalId || '',
      phone: c.phone || '',
      email: c.email || '',
      address: c.address || '',
      postalCode: c.postalCode || '',
      representative: c.representative || '',
      contactTitle: c.contactTitle || '',
      notes: c.notes || '',
      active: c.active !== false,
    });
    setError('');
  };

  const saveCp = async (e) => {
    e.preventDefault();
    if (!cForm.name.trim()) { setError('نام طرف مکاتبه را وارد کنید.'); return; }
    setBusy('cp-save');
    setError('');
    setNotice('');
    try {
      if (cEditing === 'new') await api('/api/admin/letters/counterparties', 'POST', cForm);
      else await api(`/api/admin/letters/counterparties/${cEditing}`, 'PATCH', cForm);
      await reloadCps();
      setCEditing(null);
      flash(cEditing === 'new' ? 'طرف مکاتبه ثبت شد.' : 'طرف مکاتبه به‌روزرسانی شد.');
    } catch (err) {
      fail(err, 'ذخیرهٔ طرف مکاتبه ناموفق بود.');
    } finally {
      setBusy('');
    }
  };

  const toggleCpActive = async (c) => {
    setBusy(`cp-active-${c.id}`);
    setError('');
    setNotice('');
    try {
      await api(`/api/admin/letters/counterparties/${c.id}`, 'PATCH', { active: !c.active });
      await reloadCps();
      flash(c.active ? 'طرف مکاتبه غیرفعال شد.' : 'طرف مکاتبه فعال شد.');
    } catch (err) {
      fail(err, 'تغییر وضعیت ناموفق بود.');
    } finally {
      setBusy('');
    }
  };

  const deleteCp = async (c) => {
    if (!window.confirm(`طرف مکاتبه «${c.name}» حذف شود؟`)) return;
    setBusy(`cp-del-${c.id}`);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/letters/counterparties/${c.id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'حذف طرف مکاتبه ناموفق بود.');
      await reloadCps();
      flash('طرف مکاتبه حذف شد.');
    } catch (err) {
      fail(err, 'حذف طرف مکاتبه ناموفق بود.');
    } finally {
      setBusy('');
    }
  };

  // ---------- قالب ----------
  const startNewTemplate = () => {
    setTEditing('new');
    setTForm({ name: '', kind: 'outgoing', docType: 'letter', subject: '', body: '', letterhead: '', signerTitle: '', variables: '', active: true, sortOrder: 0 });
    setError('');
  };

  const startEditTemplate = (t) => {
    setTEditing(t.id);
    setTForm({
      name: t.name || '',
      kind: t.kind || 'outgoing',
      docType: t.docType || 'letter',
      subject: t.subject || '',
      body: t.body || '',
      letterhead: t.letterhead || '',
      signerTitle: t.signerTitle || '',
      variables: Array.isArray(t.variables) && t.variables.length ? t.variables.join('، ') : '',
      active: t.active !== false,
      sortOrder: t.sortOrder || 0,
    });
    setError('');
  };

  const insertVar = (key) => {
    setTForm((f) => ({ ...f, body: `${f.body || ''}${f.body ? ' ' : ''}${key}` }));
  };

  const saveTemplate = async (e) => {
    e.preventDefault();
    if (!tForm.name.trim()) { setError('نام قالب را وارد کنید.'); return; }
    setBusy('tpl-save');
    setError('');
    setNotice('');
    try {
      const payload = { ...tForm, sortOrder: Number(tForm.sortOrder) || 0 };
      if (tEditing === 'new') await api('/api/admin/letters/templates', 'POST', payload);
      else await api(`/api/admin/letters/templates/${tEditing}`, 'PATCH', payload);
      await reloadTemplates();
      setTEditing(null);
      flash(tEditing === 'new' ? 'قالب نامه ایجاد شد.' : 'قالب نامه به‌روزرسانی شد.');
    } catch (err) {
      fail(err, 'ذخیرهٔ قالب ناموفق بود.');
    } finally {
      setBusy('');
    }
  };

  const deleteTemplate = async (t) => {
    if (!window.confirm(`قالب «${t.name}» حذف شود؟`)) return;
    setBusy(`tpl-del-${t.id}`);
    setError('');
    setNotice('');
    try {
      await api(`/api/admin/letters/templates/${t.id}`, 'DELETE');
      await reloadTemplates();
      flash('قالب نامه حذف شد.');
    } catch (err) {
      fail(err, 'حذف قالب ناموفق بود.');
    } finally {
      setBusy('');
    }
  };

  const unitOptions = units.filter((u) => u.active !== false);
  const parentOptions = unitOptions.filter((u) => u.id !== uEditing);

  return (
    <div className="letters-wrap">
      <div className="letters-toolbar">
        <div>
          <h1 className="letters-title">تنظیمات نامه‌نگاری</h1>
          <p className="letters-sub">واحدهای سازمانی، دبیرخانه‌ها، طرف‌های مکاتبه و قالب‌های نامه را اینجا مدیریت کنید.</p>
        </div>
      </div>

      {error ? <p className="form-error">{error}</p> : null}
      {notice ? <p className="letters-success">{notice}</p> : null}

      <div className="letters-tabs">
        {TABS.map((t) => (
          <button type="button" key={t.key} className={`letters-tab${tab === t.key ? ' is-active' : ''}`} onClick={() => { setTab(t.key); setError(''); setNotice(''); }}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'units' ? (
        <div className="letters-detail__body">
          {unitError ? <p className="form-error">{unitError}</p> : null}
          <section className="letters-section">
            <div className="letters-section__head">
              <h2 className="letters-section__title">واحدهای سازمانی ({faDigits(units.length)})</h2>
              {canManageUnits ? (
                <button type="button" className="btn btn--gold btn--sm" onClick={startNewUnit}>
                  <Icon name="plus" size={14} /> واحد جدید
                </button>
              ) : null}
            </div>
            {units.length === 0 ? (
              <p className="letters-empty">واحد سازمانی ثبت نشده است.</p>
            ) : (
              <div className="letters-rows">
                {units.map((u) => (
                  <div className={`letters-card${u.active === false ? ' is-done' : ''}`} key={u.id}>
                    <div className="letters-card__head">
                      <strong>{u.name}</strong>
                      {u.code ? <span className="letters-tag letters-tag--blue">{u.code}</span> : null}
                      {u.isSecretariat ? <span className="letters-tag letters-tag--gold">دبیرخانه</span> : null}
                      {u.active === false ? <span className="letters-tag letters-tag--muted">غیرفعال</span> : null}
                      {u.headName ? <span className="letters-card__meta">رئیس واحد: {u.headName}</span> : null}
                      {u.parentId ? <span className="letters-card__meta">واحد بالادستی: {units.find((x) => x.id === u.parentId)?.name || '—'}</span> : null}
                      {u.phone ? <span className="letters-card__meta">تلفن: {faDigits(u.phone)}</span> : null}
                      {u.email ? <span className="letters-card__meta">{u.email}</span> : null}
                      {canManageUnits ? (
                        <>
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => startEditUnit(u)}>
                            <Icon name="edit" size={13} /> ویرایش
                          </button>
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => deleteUnit(u)} disabled={busy === `unit-del-${u.id}`} aria-label="حذف واحد">
                            <Icon name="trash" size={13} />
                          </button>
                        </>
                      ) : null}
                    </div>
                    {u.description ? <p className="letters-text">{u.description}</p> : null}
                    {u.members?.length > 0 ? (
                      <div className="letters-chips">
                        {u.members.map((m) => (
                          <span key={m.id} className="letters-chip">
                            <span className="letters-chip__kind">{LETTER_UNIT_ROLES.find((r) => r.key === m.role)?.label || 'کارشناس'}</span>
                            {m.userName || staffName(m.userId) || '—'}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="letters-card__meta">عضوی برای این واحد ثبت نشده است.</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {canManageUnits && uEditing ? (
            <section className="letters-section">
              <h2 className="letters-section__title">{uEditing === 'new' ? 'ایجاد واحد سازمانی' : 'ویرایش واحد سازمانی'}</h2>
              <form className="letters-form" onSubmit={saveUnit}>
                <div className="letters-grid letters-grid--2">
                  <div className="form-group">
                    <label className="form-label">نام واحد <span className="letters-req">*</span></label>
                    <input className="form-input" value={uForm.name} onChange={(e) => setUForm({ ...uForm, name: e.target.value })} placeholder="مثلاً: دبیرخانه مرکزی" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">کد واحد</label>
                    <input className="form-input" value={uForm.code} onChange={(e) => setUForm({ ...uForm, code: e.target.value })} placeholder="مثلاً: DH" maxLength={12} />
                    <span className="form-hint">در شماره ثبت نامه‌های داخلی استفاده می‌شود (حروف لاتین/فارسی یا رقم، حداکثر ۱۲ نویسه).</span>
                  </div>
                  <div className="form-group">
                    <label className="form-label">واحد بالادستی</label>
                    <select className="form-input" value={uForm.parentId} onChange={(e) => setUForm({ ...uForm, parentId: e.target.value })}>
                      <option value="">— ندارد —</option>
                      {parentOptions.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">رئیس واحد</label>
                    <select className="form-input" value={uForm.headUserId} onChange={(e) => setUForm({ ...uForm, headUserId: e.target.value })}>
                      <option value="">— انتخاب کنید —</option>
                      {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.title ? ` — ${s.title}` : ''}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">تلفن</label>
                    <input className="form-input" value={uForm.phone} onChange={(e) => setUForm({ ...uForm, phone: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">ایمیل</label>
                    <input className="form-input" type="email" value={uForm.email} onChange={(e) => setUForm({ ...uForm, email: e.target.value })} dir="ltr" />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">توضیحات</label>
                  <textarea className="form-input" rows={2} value={uForm.description} onChange={(e) => setUForm({ ...uForm, description: e.target.value })} maxLength={600} />
                </div>
                <div className="letters-inline letters-inline--wrap">
                  <label className="letters-check">
                    <input type="checkbox" checked={!!uForm.isSecretariat} onChange={(e) => setUForm({ ...uForm, isSecretariat: e.target.checked })} />
                    <span>دبیرخانه است (شماره ثبت و اندیکاتور صادر می‌کند)</span>
                  </label>
                  <label className="letters-check">
                    <input type="checkbox" checked={uForm.active !== false} onChange={(e) => setUForm({ ...uForm, active: e.target.checked })} />
                    <span>فعال</span>
                  </label>
                  <div className="form-group">
                    <label className="form-label">ترتیب نمایش</label>
                    <input className="form-input" type="number" value={uForm.sortOrder} onChange={(e) => setUForm({ ...uForm, sortOrder: e.target.value })} style={{ width: 100 }} />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">اعضای واحد</label>
                  {uMembers.length > 0 ? (
                    <div className="letters-chips">
                      {uMembers.map((m) => (
                        <span key={m.userId} className="letters-chip">
                          <span className="letters-chip__kind">{LETTER_UNIT_ROLES.find((r) => r.key === m.role)?.label || 'کارشناس'}</span>
                          {m.userName || staffName(m.userId) || '—'}
                          <button type="button" className="letters-chip__x" onClick={() => setUMembers((list) => list.filter((x) => x.userId !== m.userId))} aria-label="حذف عضو">
                            <Icon name="close" size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="form-hint">هنوز عضوی اضافه نشده است.</span>
                  )}
                  <div className="letters-inline">
                    <select className="form-input" value={uMemberUser} onChange={(e) => setUMemberUser(e.target.value)}>
                      <option value="">— انتخاب کارمند —</option>
                      {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.title ? ` — ${s.title}` : ''}</option>)}
                    </select>
                    <select className="form-input" value={uMemberRole} onChange={(e) => setUMemberRole(e.target.value)}>
                      {LETTER_UNIT_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                    </select>
                    <button type="button" className="btn btn--outline btn--sm" onClick={addUnitMember} disabled={!uMemberUser}>
                      <Icon name="plus" size={14} /> افزودن عضو
                    </button>
                  </div>
                </div>

                <div className="letters-form__actions">
                  <button type="submit" className="btn btn--gold btn--sm" disabled={busy === 'unit-save'}>
                    <Icon name="check" size={14} /> {busy === 'unit-save' ? 'در حال ذخیره…' : 'ذخیرهٔ واحد'}
                  </button>
                  <button type="button" className="btn btn--outline btn--sm" onClick={cancelUnit}>انصراف</button>
                </div>
              </form>
            </section>
          ) : null}
        </div>
      ) : null}

      {tab === 'counterparties' ? (
        <div className="letters-detail__body">
          {cpError ? <p className="form-error">{cpError}</p> : null}
          <section className="letters-section">
            <div className="letters-section__head">
              <h2 className="letters-section__title">طرف‌های مکاتبه ({faDigits(cps.length)})</h2>
              {canManageCps ? (
                <button type="button" className="btn btn--gold btn--sm" onClick={startNewCp}>
                  <Icon name="plus" size={14} /> طرف مکاتبه جدید
                </button>
              ) : null}
            </div>
            {cps.length === 0 ? (
              <p className="letters-empty">طرف مکاتبه‌ای ثبت نشده است.</p>
            ) : (
              <div className="letters-rows">
                {cps.map((c) => (
                  <div className={`letters-card${c.active === false ? ' is-done' : ''}`} key={c.id}>
                    <div className="letters-card__head">
                      <strong>{c.name}</strong>
                      <span className="letters-tag letters-tag--blue">{COUNTERPARTY_TYPE_LABEL[c.type] || c.type}</span>
                      {c.active === false ? <span className="letters-tag letters-tag--muted">غیرفعال</span> : null}
                      {c.representative ? <span className="letters-card__meta">نماینده: {c.representative}{c.contactTitle ? ` (${c.contactTitle})` : ''}</span> : null}
                      {c.phone ? <span className="letters-card__meta">تلفن: {faDigits(c.phone)}</span> : null}
                      {c.email ? <span className="letters-card__meta">{c.email}</span> : null}
                      {c.letterCount != null ? <span className="letters-card__meta">{faDigits(c.letterCount)} نامه</span> : null}
                      {canManageCps ? (
                        <>
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => startEditCp(c)}>
                            <Icon name="edit" size={13} /> ویرایش
                          </button>
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => toggleCpActive(c)} disabled={busy === `cp-active-${c.id}`}>
                            {c.active === false ? 'فعال‌سازی' : 'غیرفعال‌سازی'}
                          </button>
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => deleteCp(c)} disabled={busy === `cp-del-${c.id}`} aria-label="حذف طرف مکاتبه">
                            <Icon name="trash" size={13} />
                          </button>
                        </>
                      ) : null}
                    </div>
                    {c.address ? <p className="letters-text letters-text--muted">نشانی: {c.address}</p> : null}
                    {c.notes ? <p className="letters-text">{c.notes}</p> : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          {canManageCps && cEditing ? (
            <section className="letters-section">
              <h2 className="letters-section__title">{cEditing === 'new' ? 'ثبت طرف مکاتبه' : 'ویرایش طرف مکاتبه'}</h2>
              <form className="letters-form" onSubmit={saveCp}>
                <div className="letters-grid letters-grid--3">
                  <div className="form-group">
                    <label className="form-label">نام <span className="letters-req">*</span></label>
                    <input className="form-input" value={cForm.name} onChange={(e) => setCForm({ ...cForm, name: e.target.value })} placeholder="نام سازمان، شرکت یا شخص" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">نوع</label>
                    <select className="form-input" value={cForm.type} onChange={(e) => setCForm({ ...cForm, type: e.target.value })}>
                      {COUNTERPARTY_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">شناسه ملی / کد اقتصادی</label>
                    <input className="form-input" value={cForm.nationalId} onChange={(e) => setCForm({ ...cForm, nationalId: e.target.value })} dir="ltr" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">تلفن</label>
                    <input className="form-input" value={cForm.phone} onChange={(e) => setCForm({ ...cForm, phone: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">ایمیل</label>
                    <input className="form-input" type="email" value={cForm.email} onChange={(e) => setCForm({ ...cForm, email: e.target.value })} dir="ltr" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">کد پستی</label>
                    <input className="form-input" value={cForm.postalCode} onChange={(e) => setCForm({ ...cForm, postalCode: e.target.value })} dir="ltr" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">نماینده / رابط</label>
                    <input className="form-input" value={cForm.representative} onChange={(e) => setCForm({ ...cForm, representative: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">سمت رابط</label>
                    <input className="form-input" value={cForm.contactTitle} onChange={(e) => setCForm({ ...cForm, contactTitle: e.target.value })} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">نشانی</label>
                  <input className="form-input" value={cForm.address} onChange={(e) => setCForm({ ...cForm, address: e.target.value })} maxLength={500} />
                </div>
                <div className="form-group">
                  <label className="form-label">یادداشت</label>
                  <textarea className="form-input" rows={2} value={cForm.notes} onChange={(e) => setCForm({ ...cForm, notes: e.target.value })} maxLength={1000} />
                </div>
                <label className="letters-check">
                  <input type="checkbox" checked={cForm.active !== false} onChange={(e) => setCForm({ ...cForm, active: e.target.checked })} />
                  <span>فعال</span>
                </label>
                <div className="letters-form__actions">
                  <button type="submit" className="btn btn--gold btn--sm" disabled={busy === 'cp-save'}>
                    <Icon name="check" size={14} /> {busy === 'cp-save' ? 'در حال ذخیره…' : 'ذخیره'}
                  </button>
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => setCEditing(null)}>انصراف</button>
                </div>
              </form>
            </section>
          ) : null}
        </div>
      ) : null}

      {tab === 'templates' ? (
        <div className="letters-detail__body">
          {tplError ? <p className="form-error">{tplError}</p> : null}
          <section className="letters-section">
            <div className="letters-section__head">
              <h2 className="letters-section__title">قالب‌های نامه ({faDigits(templates.length)})</h2>
              {canManageTemplates ? (
                <button type="button" className="btn btn--gold btn--sm" onClick={startNewTemplate}>
                  <Icon name="plus" size={14} /> قالب جدید
                </button>
              ) : null}
            </div>
            {templates.length === 0 ? (
              <p className="letters-empty">قالبی ثبت نشده است.</p>
            ) : (
              <div className="letters-rows">
                {templates.map((t) => (
                  <div className={`letters-card${t.active === false ? ' is-done' : ''}`} key={t.id}>
                    <div className="letters-card__head">
                      <strong>{t.name}</strong>
                      <span className="letters-tag letters-tag--dark">{KIND_LABEL[t.kind] || t.kind}</span>
                      <span className="letters-tag letters-tag--blue">{DOC_TYPE_LABEL[t.docType] || t.docType}</span>
                      {t.active === false ? <span className="letters-tag letters-tag--muted">غیرفعال</span> : null}
                      {t.subject ? <span className="letters-card__meta">موضوع: {t.subject}</span> : null}
                      {t.signerTitle ? <span className="letters-card__meta">امضاکننده: {t.signerTitle}</span> : null}
                      {canManageTemplates ? (
                        <>
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => startEditTemplate(t)}>
                            <Icon name="edit" size={13} /> ویرایش
                          </button>
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => deleteTemplate(t)} disabled={busy === `tpl-del-${t.id}`} aria-label="حذف قالب">
                            <Icon name="trash" size={13} />
                          </button>
                        </>
                      ) : null}
                    </div>
                    {t.body ? <p className="letters-text letters-text--clamp">{t.body}</p> : null}
                    {t.variables?.length > 0 ? (
                      <div className="letters-chips">
                        {t.variables.map((v) => <span key={v} className="letters-chip">{`{{${v}}}`}</span>)}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          {canManageTemplates && tEditing ? (
            <section className="letters-section">
              <h2 className="letters-section__title">{tEditing === 'new' ? 'ایجاد قالب نامه' : 'ویرایش قالب نامه'}</h2>
              <form className="letters-form" onSubmit={saveTemplate}>
                <div className="letters-grid letters-grid--3">
                  <div className="form-group">
                    <label className="form-label">نام قالب <span className="letters-req">*</span></label>
                    <input className="form-input" value={tForm.name} onChange={(e) => setTForm({ ...tForm, name: e.target.value })} placeholder="مثلاً: نامه اداری رسمی" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">نوع نامه</label>
                    <select className="form-input" value={tForm.kind} onChange={(e) => setTForm({ ...tForm, kind: e.target.value })}>
                      {LETTER_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">نوع سند</label>
                    <select className="form-input" value={tForm.docType} onChange={(e) => setTForm({ ...tForm, docType: e.target.value })}>
                      {DOC_TYPES.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">موضوع پیش‌فرض</label>
                  <input className="form-input" value={tForm.subject} onChange={(e) => setTForm({ ...tForm, subject: e.target.value })} placeholder="می‌تواند شامل متغیرهایی مثل {{موضوع}} باشد" />
                </div>
                <div className="form-group">
                  <label className="form-label">سربرگ / متن بالای نامه</label>
                  <textarea className="form-input" rows={2} value={tForm.letterhead} onChange={(e) => setTForm({ ...tForm, letterhead: e.target.value })} placeholder="نام سازمان و اطلاعات سربرگ (اختیاری)" />
                </div>
                <div className="form-group">
                  <label className="form-label">متن قالب</label>
                  <textarea className="form-input" rows={8} value={tForm.body} onChange={(e) => setTForm({ ...tForm, body: e.target.value })} />
                  <div className="letters-chips" style={{ marginTop: 8 }}>
                    {TEMPLATE_VARIABLES.map((v) => (
                      <button type="button" key={v.key} className="letters-chip letters-chip--btn" onClick={() => insertVar(v.key)} title={v.label}>
                        {v.key}
                      </button>
                    ))}
                  </div>
                  <span className="form-hint">با کلیک روی هر متغیر به انتهای متن اضافه می‌شود؛ هنگام استفاده از قالب مقادیر جایگزین می‌شوند.</span>
                </div>
                <div className="letters-grid letters-grid--3">
                  <div className="form-group">
                    <label className="form-label">سمت امضاکننده</label>
                    <input className="form-input" value={tForm.signerTitle} onChange={(e) => setTForm({ ...tForm, signerTitle: e.target.value })} placeholder="مثلاً: مدیرعامل" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">متغیرهای قالب</label>
                    <input className="form-input" value={tForm.variables} onChange={(e) => setTForm({ ...tForm, variables: e.target.value })} placeholder="با ویرگول جدا کنید" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">ترتیب نمایش</label>
                    <input className="form-input" type="number" value={tForm.sortOrder} onChange={(e) => setTForm({ ...tForm, sortOrder: e.target.value })} />
                  </div>
                </div>
                <label className="letters-check">
                  <input type="checkbox" checked={tForm.active !== false} onChange={(e) => setTForm({ ...tForm, active: e.target.checked })} />
                  <span>فعال</span>
                </label>
                <div className="letters-form__actions">
                  <button type="submit" className="btn btn--gold btn--sm" disabled={busy === 'tpl-save'}>
                    <Icon name="check" size={14} /> {busy === 'tpl-save' ? 'در حال ذخیره…' : 'ذخیرهٔ قالب'}
                  </button>
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => setTEditing(null)}>انصراف</button>
                </div>
              </form>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
