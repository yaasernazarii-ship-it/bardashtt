// کمک‌تابع‌های سمت سرور «اتوماسیون نامه‌نگاری اداری»: کنترل دسترسی، شماره‌گذاری
// اتمیک، ثبت رویداد در خط زمانی نامه و اطلاع‌رسانی.
import { randomBytes } from 'crypto';
import { prisma } from './prisma';
import { getSessionUser } from './auth';
import { canUsePermission, isFullManager } from './staffPermissions';
import { notifyUsers } from './notifications';
import { enqueueSmsForUsers } from './smsQueue';
import {
  KIND_PREFIX,
  STATUSES,
  DOC_TYPES,
  PRIORITIES,
  CONFIDENTIALITIES,
  DELIVERY_METHODS,
  RECIPIENT_KINDS,
  SIGN_ROLES,
  WORKFLOW_ACTIONS,
  splitTags,
  formatRegisterNo,
  shamsiYearOf,
  tehranDateKey,
} from './letters';

// همهٔ مسیرهای API نامه‌نگاری از این نگهبان رد می‌شوند.
// مدیر/ادیتور (isFullManager) و همکار دارای مجوز «letters» مجازند.
export async function lettersGuard() {
  const user = await getSessionUser();
  if (!user) {
    return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  }
  if (!canUsePermission(user, 'letters')) {
    return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  }
  return { user };
}

export function actorName(user) {
  return user?.displayName || user?.username || user?.phone || '';
}

// شمارندهٔ سالانه؛ upsert روی کلید یکتا اتمیک است و در درخواست‌های هم‌زمان
// شمارهٔ تکراری نمی‌دهد. باید داخل تراکنش صدا زده شود.
export async function nextSequence(tx, key) {
  const row = await tx.letterSequence.upsert({
    where: { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return row.value;
}

// تخصیص شماره ثبت دفتر اندیکاتور (سراسری در سال) و شماره اندیکاتور (به تفکیک نوع در سال).
export async function allocateNumbers(tx, { kind, dateIso, unitCode }) {
  const year = shamsiYearOf(dateIso || tehranDateKey());
  const registerSeq = await nextSequence(tx, `register:${year}`);
  const indicatorSeq = await nextSequence(tx, `indicator:${year}:${kind}`);
  return {
    year,
    registerSeq,
    registerNo: formatRegisterNo(year, registerSeq),
    indicatorNo: `${KIND_PREFIX[kind] || 'ن'} ${unitCode ? `${unitCode}/` : ''}${year}/${String(indicatorSeq).padStart(4, '0')}`,
    indicatorSeq,
  };
}

// کد رهگیری عمومی برای پیگیری/استعلام بیرونی (بدون وابستگی به شناسهٔ داخلی).
export function makePublicCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(10);
  let out = '';
  for (let i = 0; i < 10; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return `LT-${out.slice(0, 5)}-${out.slice(5)}`;
}

// ثبت رویداد در خط زمانی نامه.
export async function addLetterEvent(tx, { letterId, type, message, user, meta }) {
  if (!letterId || !type) return;
  let safeMeta;
  if (meta !== undefined && meta !== null) {
    try { safeMeta = JSON.parse(JSON.stringify(meta)); } catch { safeMeta = undefined; }
  }
  await tx.letterEvent.create({
    data: {
      letterId,
      type: String(type).slice(0, 40),
      message: String(message || '').slice(0, 600),
      userId: user?.id || null,
      userName: actorName(user),
      ...(safeMeta !== undefined ? { meta: safeMeta } : {}),
    },
  });
}

// اعلان درون‌برنامه‌ای + صف پیامک (فقط برای گیرندگانی که حساب هنرجو با شمارهٔ معتبر دارند).
export async function notifyLetterUsers(userIds, { title, body, href, smsPrefix }) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (ids.length === 0) return;
  try {
    await notifyUsers(ids, { title, body, href, kind: 'letters' });
  } catch { /* اعلان حیاتی نیست */ }
  try {
    await enqueueSmsForUsers(ids, {
      kind: 'letters',
      body: `${title}${body ? ` — ${body}` : ''}`.slice(0, 300),
      dedupePrefix: smsPrefix || `letter:${href || ''}:${title.slice(0, 40)}`,
    });
  } catch { /* پیامک اختیاری است */ }
}

// فقط فایل‌هایی که خودمان در پوشهٔ اختصاصی نامه‌ها ذخیره کرده‌ایم (نام ساده بدون مسیر).
export const SAFE_STORED_NAME = /^[a-zA-Z0-9._-]+$/;

export function normalizeStoredName(value) {
  const name = String(value || '').trim();
  if (!name || name.includes('..') || !SAFE_STORED_NAME.test(name)) return '';
  return name;
}

export async function letterUnitCode(tx, unitId) {
  if (!unitId) return '';
  const unit = await tx.orgUnit.findUnique({ where: { id: unitId }, select: { code: true } });
  return unit?.code ? String(unit.code).trim().slice(0, 16) : '';
}

// ثبت نامه داخل تراکنش: شماره ثبت/اندیکاتور، کد رهگیری عمومی و رویداد ثبت.
// ورودی letter باید فیلدهای kind/sourceUnitId/targetUnitId/letterDate/receivedDate/publicCode را داشته باشد.
export async function registerLetterTx(tx, { letter, dateIso, user }) {
  const today = dateIso || tehranDateKey();
  const unitId = letter.kind === 'incoming'
    ? (letter.targetUnitId || letter.sourceUnitId)
    : (letter.sourceUnitId || letter.targetUnitId);
  const unitCode = await letterUnitCode(tx, unitId);
  const nums = await allocateNumbers(tx, {
    kind: letter.kind,
    dateIso: letter.letterDate || letter.receivedDate || today,
    unitCode,
  });
  const data = {
    status: 'registered',
    registerNo: nums.registerNo,
    indicatorNo: nums.indicatorNo,
    sequenceYear: nums.year,
    registerSeq: nums.registerSeq,
    publicCode: letter.publicCode || makePublicCode(),
    letterDate: letter.letterDate || today,
    receivedDate: letter.kind === 'incoming' ? (letter.receivedDate || today) : letter.receivedDate,
  };
  await tx.letter.update({ where: { id: letter.id }, data });
  await addLetterEvent(tx, {
    letterId: letter.id,
    type: 'registered',
    message: `نامه با شماره ثبت ${nums.registerNo} و شماره اندیکاتور ${nums.indicatorNo} ثبت شد.`,
    user,
    meta: { registerNo: nums.registerNo, indicatorNo: nums.indicatorNo },
  });
  return { ...data, ...nums };
}

// آیا کاربر عضو واحد سازمانی است؟
export async function isUnitMember(userId, unitId) {
  if (!userId || !unitId) return false;
  const row = await prisma.orgUnitMember.findUnique({
    where: { unitId_userId: { unitId, userId } },
    select: { id: true },
  }).catch(() => null);
  return Boolean(row);
}

// مجوز اقدام روی یک مرحله/ارجاع: مسئول مستقیم، عضو واحد مسئول، یا مدیر کامل.
export async function canActFor(user, { userId, unitId } = {}) {
  if (!user) return false;
  if (isFullManager(user)) return true;
  if (userId && userId === user.id) return true;
  if (unitId) return isUnitMember(user.id, unitId);
  return false;
}

// نام واحدهای یک کاربر (برای از پیش پر کردن مبدأ ارجاع).
export async function userUnitIds(userId) {
  if (!userId) return [];
  const rows = await prisma.orgUnitMember.findMany({ where: { userId }, select: { unitId: true } }).catch(() => []);
  return rows.map((r) => r.unitId);
}

export function intOrNull(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

export function clampText(value, max = 500) {
  return String(value ?? '').trim().slice(0, max);
}

export function isDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

const keySet = (list) => new Set(list.map((item) => item.key));
const KIND_KEYS = keySet([
  { key: 'incoming' }, { key: 'outgoing' }, { key: 'internal' },
]);
const DOC_TYPE_KEYS = keySet(DOC_TYPES);
const STATUS_KEYS = keySet(STATUSES);
const PRIORITY_KEYS = keySet(PRIORITIES);
const CONF_KEYS = keySet(CONFIDENTIALITIES);
const DELIVERY_KEYS = keySet(DELIVERY_METHODS);
const RECIPIENT_KEYS = keySet(RECIPIENT_KINDS);
const SIGN_ROLE_KEYS = keySet(SIGN_ROLES);
const WORKFLOW_KEYS = keySet(WORKFLOW_ACTIONS);

export { STATUS_KEYS, RECIPIENT_KEYS, SIGN_ROLE_KEYS, WORKFLOW_KEYS };

// فقط فیلدهای مجاز را از بدنهٔ درخواست برمی‌دارد و نوع/طول هرکدام را اصلاح می‌کند.
// خروجی: { data, error }
export function cleanLetterFields(body = {}, { partial = false } = {}) {
  const src = body && typeof body === 'object' ? body : {};
  const has = (key) => Object.prototype.hasOwnProperty.call(src, key);
  const data = {};

  if (has('kind') || !partial) {
    const kind = String(src.kind || 'outgoing');
    if (!KIND_KEYS.has(kind)) return { error: 'نوع نامه نامعتبر است.' };
    data.kind = kind;
  }
  if (has('docType') || !partial) {
    const docType = String(src.docType || 'letter');
    if (!DOC_TYPE_KEYS.has(docType)) return { error: 'نوع سند نامعتبر است.' };
    data.docType = docType;
  }
  if (has('subject') || !partial) {
    const subject = clampText(src.subject, 300);
    if (!subject) return { error: 'موضوع نامه را وارد کنید.' };
    data.subject = subject;
  }
  if (has('body')) data.body = String(src.body ?? '').slice(0, 30000);
  if (has('summary')) data.summary = clampText(src.summary, 600) || null;
  if (has('letterNo')) data.letterNo = clampText(src.letterNo, 80) || null;
  if (has('archiveNo')) data.archiveNo = clampText(src.archiveNo, 80) || null;

  if (has('priority')) {
    const v = String(src.priority || 'normal');
    if (!PRIORITY_KEYS.has(v)) return { error: 'اولویت نامعتبر است.' };
    data.priority = v;
  }
  if (has('confidentiality')) {
    const v = String(src.confidentiality || 'normal');
    if (!CONF_KEYS.has(v)) return { error: 'سطح محرمانگی نامعتبر است.' };
    data.confidentiality = v;
  }
  if (has('status')) {
    const v = String(src.status || 'draft');
    if (!STATUS_KEYS.has(v)) return { error: 'وضعیت نامعتبر است.' };
    data.status = v;
  }
  if (has('deliveryMethod')) {
    const v = String(src.deliveryMethod || '');
    data.deliveryMethod = DELIVERY_KEYS.has(v) ? v : null;
  }
  if (has('pageCount')) data.pageCount = intOrNull(src.pageCount);
  if (has('copies')) data.copies = intOrNull(src.copies) ?? 1;
  if (has('tags')) data.tags = splitTags(src.tags).slice(0, 20).map((t) => t.slice(0, 40));

  const textFields = [
    'senderName', 'senderTitle', 'senderOrg',
    'recipientName', 'recipientTitle', 'recipientOrg',
  ];
  for (const field of textFields) {
    if (has(field)) data[field] = clampText(src[field], 200) || null;
  }
  const idFields = ['counterpartyId', 'sourceUnitId', 'targetUnitId', 'inReplyToId'];
  for (const field of idFields) {
    if (has(field)) data[field] = clampText(src[field], 60) || null;
  }
  const dateFields = ['letterDate', 'receivedDate', 'dueDate'];
  for (const field of dateFields) {
    if (has(field)) {
      const v = String(src[field] || '').trim();
      if (v && !isDateKey(v)) return { error: 'قالب تاریخ نامعتبر است.' };
      data[field] = v || null;
    }
  }
  return { data };
}

// گیرندگان داخلی: [{ kind, userId, unitId, userName }]
export function cleanRecipients(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list.slice(0, 150)) {
    if (!item || typeof item !== 'object') continue;
    const kind = RECIPIENT_KEYS.has(item.kind) ? item.kind : 'to';
    const userId = clampText(item.userId, 60) || null;
    const unitId = clampText(item.unitId, 60) || null;
    if (!userId && !unitId) continue;
    const key = `${kind}:${userId || ''}:${unitId || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ kind, userId, unitId, userName: clampText(item.userName, 160) || null });
  }
  return out;
}

// امضاکنندگان: [{ userId, userName, title, role, order }]
export function cleanSigners(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list.slice(0, 30)) {
    if (!item || typeof item !== 'object') continue;
    const userId = clampText(item.userId, 60);
    if (!userId || seen.has(userId)) continue;
    seen.add(userId);
    out.push({
      userId,
      userName: clampText(item.userName, 160),
      title: clampText(item.title, 120) || null,
      role: SIGN_ROLE_KEYS.has(item.role) ? item.role : 'signer',
      order: Number.isFinite(Number(item.order)) ? Math.trunc(Number(item.order)) : out.length,
    });
  }
  return out;
}

// مراحل گردش کار: [{ title, action, userId, userName, unitId, order, comment }]
export function cleanWorkflow(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const userId = clampText(item.userId, 60) || null;
    const unitId = clampText(item.unitId, 60) || null;
    const title = clampText(item.title, 200) || null;
    if (!userId && !unitId && !title) continue;
    out.push({
      title,
      action: WORKFLOW_KEYS.has(item.action) ? item.action : 'review',
      userId,
      userName: clampText(item.userName, 160) || null,
      unitId,
      comment: clampText(item.comment, 500) || null,
      order: Number.isFinite(Number(item.order)) ? Math.trunc(Number(item.order)) : out.length,
    });
  }
  return out;
}

export { prisma };
