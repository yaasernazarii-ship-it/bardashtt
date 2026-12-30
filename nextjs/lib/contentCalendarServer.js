import { prisma } from './prisma';
import { getSessionUser } from './auth';
import { canUsePermission } from './staffPermissions';
import {
  PLATFORMS,
  ITEM_STATUSES,
  PILLARS,
  GOAL_CATEGORIES,
  GOAL_PERIODS,
  GOAL_PRIORITIES,
} from './contentCalendar';

// همهٔ مسیرهای API تقویم محتوا از این نگهبان رد می‌شوند.
// مدیر/ادیتور (isFullManager) و همکار دارای مجوز «content-calendar» مجازند.
export async function contentCalendarGuard() {
  const user = await getSessionUser();
  if (!user) {
    return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  }
  if (!canUsePermission(user, 'content-calendar')) {
    return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  }
  return { user };
}

export function actorName(user) {
  return user?.displayName || user?.username || user?.phone || '';
}

export function clampText(value, max = 500) {
  return String(value ?? '').trim().slice(0, max);
}

export function isDateKey(value) {
  const s = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isTimeKey(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''));
}

const PLATFORM_KEYS = new Set(PLATFORMS.map((p) => p.key));
const ITEM_STATUS_KEYS = new Set(ITEM_STATUSES.map((s) => s.key));
const PILLAR_KEYS = new Set(PILLARS.map((p) => p.key));
const GOAL_CATEGORY_KEYS = new Set(GOAL_CATEGORIES.map((c) => c.key));
const GOAL_PERIOD_KEYS = new Set(GOAL_PERIODS.map((p) => p.key));
const GOAL_PRIORITY_KEYS = new Set(GOAL_PRIORITIES.map((p) => p.key));

export const ITEM_FORMAT_KEYS = new Set(['post', 'carousel', 'reel', 'story', 'live', 'video', 'article']);

// پاک‌سازی فیلدهای یک آیتم تقویم؛ برای ویرایش جزئی (partial) فقط فیلدهای آمده تغییر می‌کنند.
export function cleanItemFields(src, { partial = false } = {}) {
  if (!src || typeof src !== 'object') return { error: 'درخواست نامعتبر است.' };
  const data = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(src, k);

  if (!partial || has('title')) {
    const title = clampText(src.title, 200);
    if (!title) return { error: 'عنوان محتوا را بنویسید.' };
    data.title = title;
  }
  if (!partial || has('platform')) {
    const platform = String(src.platform || 'instagram');
    if (!PLATFORM_KEYS.has(platform)) return { error: 'پلتفرم نامعتبر است.' };
    data.platform = platform;
  }
  if (!partial || has('format')) {
    const format = String(src.format || 'post');
    if (!ITEM_FORMAT_KEYS.has(format)) return { error: 'قالب محتوا نامعتبر است.' };
    data.format = format;
  }
  if (!partial || has('status')) {
    const status = String(src.status || 'idea');
    if (!ITEM_STATUS_KEYS.has(status)) return { error: 'وضعیت محتوا نامعتبر است.' };
    data.status = status;
  }
  if (has('pillar')) {
    const pillar = String(src.pillar || '').trim();
    if (pillar && !PILLAR_KEYS.has(pillar)) return { error: 'ستون محتوایی نامعتبر است.' };
    data.pillar = pillar || null;
  }
  if (!partial || has('scheduledDate')) {
    const date = String(src.scheduledDate || '').trim();
    if (!isDateKey(date)) return { error: 'تاریخ انتشار نامعتبر است.' };
    data.scheduledDate = date;
  }
  if (has('scheduledTime')) {
    const time = String(src.scheduledTime || '').trim();
    if (time && !isTimeKey(time)) return { error: 'ساعت انتشار باید به شکل HH:mm باشد.' };
    data.scheduledTime = time || null;
  }
  if (has('notes')) data.notes = clampText(src.notes, 3000) || null;
  if (has('ownerId')) data.ownerId = clampText(src.ownerId, 60) || null;
  if (has('ownerName')) data.ownerName = clampText(src.ownerName, 120) || null;
  if (has('goalId')) data.goalId = clampText(src.goalId, 60) || null;

  return { data };
}

// پاک‌سازی فیلدهای یک هدف تقویم محتوا (مأموریت، مسئولیت‌ها، مسئول، شاخص و …).
export function cleanGoalFields(src, { partial = false } = {}) {
  if (!src || typeof src !== 'object') return { error: 'درخواست نامعتبر است.' };
  const data = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(src, k);

  if (!partial || has('title')) {
    const title = clampText(src.title, 200);
    if (!title) return { error: 'عنوان هدف را بنویسید.' };
    data.title = title;
  }
  if (has('mission')) data.mission = clampText(src.mission, 2000) || null;
  if (has('responsibilities')) data.responsibilities = clampText(src.responsibilities, 3000) || null;
  if (has('ownerId')) data.ownerId = clampText(src.ownerId, 60) || null;
  if (has('ownerName')) data.ownerName = clampText(src.ownerName, 120) || null;
  if (has('category')) {
    const category = String(src.category || '').trim();
    if (category && !GOAL_CATEGORY_KEYS.has(category)) return { error: 'دسته‌بندی هدف نامعتبر است.' };
    data.category = category || null;
  }
  if (!partial || has('period')) {
    const period = String(src.period || 'ongoing');
    if (!GOAL_PERIOD_KEYS.has(period)) return { error: 'بازهٔ هدف نامعتبر است.' };
    data.period = period;
  }
  if (!partial || has('priority')) {
    const priority = String(src.priority || 'medium');
    if (!GOAL_PRIORITY_KEYS.has(priority)) return { error: 'اولویت هدف نامعتبر است.' };
    data.priority = priority;
  }
  if (has('metric')) data.metric = clampText(src.metric, 240) || null;
  if (has('targetValue')) data.targetValue = clampText(src.targetValue, 240) || null;
  if (has('dueDate')) {
    const due = String(src.dueDate || '').trim();
    if (due && !isDateKey(due)) return { error: 'قالب تاریخ پایان نامعتبر است.' };
    data.dueDate = due || null;
  }
  if (has('sortOrder')) {
    const n = Number(src.sortOrder);
    data.sortOrder = Number.isFinite(n) ? Math.max(-9999, Math.min(9999, Math.trunc(n))) : 0;
  }

  return { data };
}

const MISSION_KIND_KEYS = new Set(['mission', 'note']);
const MISSION_STATUS_KEYS = new Set(['open', 'in_progress', 'done', 'cancelled']);
const MISSION_PRIORITY_KEYS = new Set(['high', 'medium', 'low']);

// پاک‌سازی فیلدهای یک مأموریت / یادداشت تقویم محتوا.
export function cleanMissionFields(src, { partial = false } = {}) {
  if (!src || typeof src !== 'object') return { error: 'درخواست نامعتبر است.' };
  const data = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(src, k);

  if (!partial || has('kind')) {
    const kind = String(src.kind || 'mission');
    if (!MISSION_KIND_KEYS.has(kind)) return { error: 'نوع مأموریت نامعتبر است.' };
    data.kind = kind;
  }
  if (!partial || has('title')) {
    const title = clampText(src.title, 200);
    if (!title) return { error: 'عنوان مأموریت یا یادداشت را بنویسید.' };
    data.title = title;
  }
  if (has('description')) data.description = clampText(src.description, 3000) || null;
  if (has('assigneeId')) data.assigneeId = clampText(src.assigneeId, 60) || null;
  if (has('assigneeName')) data.assigneeName = clampText(src.assigneeName, 120) || null;
  if (!partial || has('status')) {
    const status = String(src.status || 'open');
    if (!MISSION_STATUS_KEYS.has(status)) return { error: 'وضعیت مأموریت نامعتبر است.' };
    data.status = status;
  }
  if (!partial || has('priority')) {
    const priority = String(src.priority || 'medium');
    if (!MISSION_PRIORITY_KEYS.has(priority)) return { error: 'اولویت مأموریت نامعتبر است.' };
    data.priority = priority;
  }
  if (has('dueDate')) {
    const due = String(src.dueDate || '').trim();
    if (due && !isDateKey(due)) return { error: 'قالب تاریخ نامعتبر است.' };
    data.dueDate = due || null;
  }

  return { data };
}

// فهرست کارکنان برای انتخاب «مسئول»: مدیران/ادیتورهای فعال + همکاران با مجوز تقویم محتوا.
export async function contentCalendarStaff() {
  const users = await prisma.user.findMany({
    where: { active: true, role: { in: ['admin', 'editor', 'staff'] } },
    orderBy: [{ displayName: 'asc' }, { username: 'asc' }],
    select: { id: true, displayName: true, username: true, phone: true, role: true, staffTitle: true, staffPermissions: true, staffAccessEnabled: true },
  });
  return users
    .filter((u) => u.role === 'admin' || u.role === 'editor' || canUsePermission(u, 'content-calendar'))
    .map((u) => ({
      id: u.id,
      name: u.displayName || u.username || u.phone || 'کاربر',
      username: u.username || '',
      phone: u.phone || '',
      role: u.role,
      title: u.staffTitle || '',
    }));
}

export { prisma };
