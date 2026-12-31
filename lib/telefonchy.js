// اتصال تلفنچی (تلفن ابری/تلفن گویا) به سایت:
// ۱) وب‌هوک رویداد تماس (ringing/hangup) را با توکن وب‌سرویس می‌پذیرد،
// ۲) تماس‌ها را با کاربران و پاسخ‌های فرم تطبیق می‌دهد تا در «CRM» سایت دیده شوند،
// ۳) تماس سریع (Click to Call) را از داخل پنل به وب‌سرویس تلفنچی می‌فرستد.
//
// فقط سمت سرور استفاده می‌شود؛ توکن هرگز به کلاینت برگردانده نمی‌شود.
import { timingSafeEqual } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { normalizePhone } from './forms';

export const TELEFONCHY_API_BASE = 'https://panel.telefonchy.com/webservice/v1';
export const TELEFONCHY_CONFIG_ID = 'default';

// آدرس عمومی وب‌هوک که باید در پنل تلفنچی ثبت شود.
export function telefonchyWebhookUrl() {
  const base = (process.env.SITE_URL || 'https://www.bardashtt.com').replace(/\/+$/, '');
  return `${base}/api/webhooks/telefonchy`;
}

export function normalizeCallPhone(value) {
  return normalizePhone(value);
}

function cleanText(value, max) {
  return String(value ?? '').replace(/\u0000/g, '').trim().slice(0, max);
}

// زمان‌های تلفنچی به شکل «YYYY-MM-DD HH:mm:ss» به وقت تهران می‌آیند.
// بدون پسوند منطقهٔ زمانی، تاریخ بدون +03:30 به وقت UTC تفسیر می‌شد و ساعت
// تماس‌ها ۳ ساعت و نیم جابه‌جا می‌شد.
const TEHRAN_OFFSET = '+03:30';

export function parseTelefonchyDate(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  // ثانیه‌ها ممکن است اعشاری باشند: «2026-12-28 16:26:26.786975»
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
  if (m) {
    const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}${TEHRAN_OFFSET}`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(text);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function secretsEqual(a, b) {
  const left = Buffer.from(String(a ?? ''), 'utf8');
  const right = Buffer.from(String(b ?? ''), 'utf8');
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}

export async function getTelefonchyConfig() {
  let row = null;
  try {
    row = await prisma.telefonchyConfig.findUnique({ where: { id: TELEFONCHY_CONFIG_ID } });
  } catch {
    row = null;
  }
  const envToken = cleanText(process.env.TELEFONCHY_WEBSERVICE_TOKEN, 300);
  const token = envToken || cleanText(row?.token, 300);
  return {
    token,
    tokenSource: envToken ? 'env' : cleanText(row?.token, 300) ? 'panel' : '',
    serviceId: cleanText(row?.serviceId, 120),
    exten: cleanText(row?.exten, 40),
    services: Array.isArray(row?.services) ? row.services : [],
    updatedAt: row?.updatedAt || null,
    updatedByName: cleanText(row?.updatedByName, 120),
  };
}

// توکن مورد انتظار وب‌هوک: متغیر محیطی سرور اولویت دارد، وگرنه توکن ذخیره‌شده
// در پنل. خروجی خالی یعنی هنوز هیچ توکنی تنظیم نشده است.
export async function verifyWebhookToken(received) {
  const envToken = cleanText(process.env.TELEFONCHY_WEBSERVICE_TOKEN, 300);
  let expected = envToken;
  if (!expected) {
    try {
      const row = await prisma.telefonchyConfig.findUnique({
        where: { id: TELEFONCHY_CONFIG_ID },
        select: { token: true },
      });
      expected = cleanText(row?.token, 300);
    } catch {
      expected = '';
    }
  }
  if (!expected) return { ok: false, reason: 'not_configured' };
  if (typeof received !== 'string' || !secretsEqual(expected, received)) {
    return { ok: false, reason: 'unauthorized' };
  }
  return { ok: true };
}

// بدنهٔ وب‌هوک رویداد تماس: فیلدها در ریشهٔ پیام‌اند (لایهٔ data ندارد).
export function extractWebhookCall(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { error: 'ساختار پیام معتبر نیست.' };
  }
  const cuid = cleanText(payload.cuid ?? payload.unique_id, 120);
  if (!cuid) return { error: 'شناسهٔ تماس (cuid) ارسال نشده است.' };

  const event = cleanText(payload.event, 20).toLowerCase();
  if (event !== 'ringing' && event !== 'hangup') {
    return { error: 'نوع رویداد تماس معتبر نیست.' };
  }

  const type = cleanText(payload.type, 20).toLowerCase();
  const direction = type === 'outgoing' ? 'outgoing' : 'incoming';
  const src = cleanText(payload.src, 64);
  // تماس خروجی: تلفنچی شمارهٔ مقصد را در «dst» (یا «dest») می‌فرستد و «src» داخلیِ
  // سازمان است؛ «dest» خالی باشد به «dst» برمی‌گردیم.
  const dest = cleanText(payload.dest ?? payload.dst, 64);
  // اگر در تماس خروجی هنوز مقصدی نیست ولی src شمارهٔ موبایل مشتری است (ردیف‌های قدیمی)
  // همان را به‌عنوان شمارهٔ مشتری برمی‌داریم تا تماس در فهرست شماره‌دار بماند.
  const customerRaw = direction === 'incoming'
    ? src
    : (dest || (/^09\d{9}$/.test(normalizeCallPhone(src)) ? src : ''));
  const customerPhone = normalizeCallPhone(customerRaw);
  const occurredAt = parseTelefonchyDate(payload.datetime || payload.date);

  return {
    cuid,
    serviceId: cleanText(payload.service_id, 120),
    direction,
    src,
    dest,
    customerPhone,
    trunkNumber: cleanText(payload.trunk_number, 64),
    trunkName: cleanText(payload.trunk_outgoing || payload.trunk_incoming, 120),
    event,
    occurredAt,
  };
}

// یک رویداد تأییدشده را ذخیره می‌کند: ردیف تماس را می‌سازد/به‌روز می‌کند و
// رویداد خام (بدون توکن) را ثبت می‌کند. تکراری‌بودن رویداد (ارسال مجدد
// تلفنچی) با ترکیب callId + event + occurredAt تشخیص داده می‌شود.
export async function recordCallEvent(payload) {
  const call = extractWebhookCall(payload);
  if (call.error) return call;

  const now = new Date();
  const occurredAt = call.occurredAt || now;

  const safePayload = { ...payload };
  delete safePayload.webservice_token;

  let row = await prisma.telefonchyCall.findUnique({ where: { cuid: call.cuid } });
  let created = false;

  if (!row) {
    try {
      row = await prisma.telefonchyCall.create({
        data: {
          cuid: call.cuid,
          serviceId: call.serviceId,
          direction: call.direction,
          src: call.src,
          dest: call.dest,
          customerPhone: call.customerPhone,
          trunkNumber: call.trunkNumber,
          trunkName: call.trunkName,
          status: call.event,
          occurredAt: call.occurredAt,
          firstEventAt: occurredAt,
          lastEventAt: occurredAt,
          hangupAt: call.event === 'hangup' ? occurredAt : null,
          eventsCount: 0,
        },
      });
      created = true;
    } catch (err) {
      // هم‌زمانی دو رویداد یک تماس: ردیف را با درخواست دیگر ساخته‌اند.
      if (err?.code !== 'P2002') throw err;
      row = await prisma.telefonchyCall.findUnique({ where: { cuid: call.cuid } });
      if (!row) throw err;
    }
  }

  const duplicate = await prisma.telefonchyCallEvent.findFirst({
    where: { callId: row.id, event: call.event, occurredAt: call.occurredAt },
    select: { id: true },
  });
  if (duplicate) {
    return { callId: row.id, created, duplicate: true };
  }

  const lastEventAt = occurredAt > row.lastEventAt ? occurredAt : row.lastEventAt;
  const hangupAt = row.hangupAt || (call.event === 'hangup' ? occurredAt : null);

  await prisma.$transaction([
    prisma.telefonchyCall.update({
      where: { id: row.id },
      data: {
        serviceId: call.serviceId || row.serviceId,
        direction: call.direction,
        src: call.src || row.src,
        dest: call.dest || row.dest,
        customerPhone: call.customerPhone || row.customerPhone,
        trunkNumber: call.trunkNumber || row.trunkNumber,
        trunkName: call.trunkName || row.trunkName,
        // رویداد hangup پایانی است؛ ringing دیرهنگام نباید وضعیت را برگرداند.
        status: row.status === 'hangup' ? 'hangup' : call.event,
        occurredAt: call.occurredAt || row.occurredAt,
        lastEventAt,
        hangupAt,
        eventsCount: { increment: 1 },
      },
    }),
    prisma.telefonchyCallEvent.create({
      data: {
        callId: row.id,
        event: call.event,
        type: call.direction,
        src: call.src,
        dest: call.dest,
        occurredAt: call.occurredAt,
        payload: safePayload,
      },
    }),
  ]);

  return { callId: row.id, created, duplicate: false };
}

// ───────────────────── تطبیق تماس با مشتری‌ها (CRM و فرم‌ها) ─────────────────────

function emptyMatch() {
  return { users: [], enrollments: [], responses: [] };
}

// تبدیل مقدار یک فیلد فرم به متن قابل نمایش (آرایه، عکس و عدد را هم پوشش می‌دهد).
function formValueText(value, type) {
  if (value === undefined || value === null || value === '') return '';
  if (Array.isArray(value)) {
    return value.map((v) => formValueText(v, type)).filter(Boolean).join('، ');
  }
  if (typeof value === 'object') {
    try { return JSON.stringify(value).slice(0, 300); } catch { return ''; }
  }
  const text = String(value).trim();
  if (!text) return '';
  return text.slice(0, 500);
}

// فهرست مقادیر فیلدهای یک پاسخ فرم به همراه برچسب فیلد از تعریف فرم.
// فقط فیلدهایی که مقدار دارند برمی‌گردند؛ عکس و لینک هم با نوعشان مشخص‌اند.
function formResponseFields(formFields, data) {
  const defs = Array.isArray(formFields) ? formFields : [];
  const source = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  const out = [];
  for (const def of defs) {
    if (!def || typeof def !== 'object' || !def.id) continue;
    const text = formValueText(source[def.id], def.type);
    if (!text) continue;
    out.push({ label: cleanText(def.label, 120) || 'فیلد', value: text, type: cleanText(def.type, 20) || 'text' });
  }
  // اگر تعریف فرم در دسترس نبود، خودِ کلیدهای پاسخ را نشان می‌دهیم.
  if (out.length === 0) {
    for (const [key, value] of Object.entries(source)) {
      const text = formValueText(value);
      if (text) out.push({ label: cleanText(key, 120), value: text, type: 'text' });
    }
  }
  return out.slice(0, 16);
}

function parseJsonSafe(value) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return []; }
}

// برای فهرست شماره‌ها (به شکل 09...) همهٔ کاربران، ثبت‌نام‌های دوره و پاسخ‌های
// فرمِ دارای همان شماره (یا شمارهٔ مشابه هم‌موبایل) را پیدا می‌کند. پاسخ‌های فرم
// به‌صورت JSON ذخیره می‌شوند و جست‌وجو با LIKE روی متنِ JSON انجام می‌شود.
// خروجی: Map<phone, { users: [], enrollments: [], responses: [] }>
export async function findPhoneMatches(phones) {
  const list = [...new Set(
    (Array.isArray(phones) ? phones : [])
      .map((p) => normalizeCallPhone(p))
      .filter(Boolean),
  )].slice(0, 120);

  const byPhone = new Map(list.map((phone) => [phone, emptyMatch()]));
  if (!list.length) return byPhone;

  const userOr = [];
  const enrollmentOr = [];
  for (const phone of list) {
    const tail = phone.slice(1); // 912...
    userOr.push({ phone });
    userOr.push({ phone: { endsWith: tail } });
    userOr.push({ contactPhone: { endsWith: tail } });
    enrollmentOr.push({ phone });
    enrollmentOr.push({ phone: { endsWith: tail } });
  }

  const patterns = list.map((phone) => `%${phone}%`);

  const [users, enrollments, responseRows] = await Promise.all([
    prisma.user.findMany({
      where: { OR: userOr },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, phone: true, contactPhone: true, displayName: true, username: true, role: true,
        city: true, company: true, activityField: true, photoUrl: true, nationalId: true,
        birthDate: true, gender: true, active: true, deletedAt: true, createdAt: true,
      },
      take: 200,
    }).catch(() => []),
    prisma.enrollment.findMany({
      where: { OR: enrollmentOr },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, phone: true, courseKey: true, fullName: true, courseTitle: true, status: true,
        actorType: true, createdAt: true,
      },
      take: 200,
    }).catch(() => []),
    prisma.$queryRaw`
      SELECT r."id" AS "id", r."formId" AS "formId", r."data"::text AS "dataText",
             r."createdAt" AS "createdAt", r."paymentStatus" AS "paymentStatus",
             f."title" AS "formTitle", f."slug" AS "formSlug", f."fields"::text AS "formFields"
      FROM "FormResponse" r
      JOIN "Form" f ON f."id" = r."formId"
      WHERE r."data"::text LIKE ANY(ARRAY[${Prisma.join(patterns)}]::text[])
      ORDER BY r."createdAt" DESC
      LIMIT 400
    `.catch(() => []),
  ]);

  const phonesOfUser = (row) => {
    const set = new Set();
    const a = normalizeCallPhone(row.phone);
    const b = normalizeCallPhone(row.contactPhone);
    if (a) set.add(a);
    if (b) set.add(b);
    return set;
  };

  const userMatches = (row, phone) => {
    const tail = phone.slice(1);
    const exact = normalizeCallPhone(row.phone) === phone || normalizeCallPhone(row.contactPhone) === phone;
    if (exact) return true;
    const digits = String(row.phone || '').replace(/\D/g, '');
    const contactDigits = String(row.contactPhone || '').replace(/\D/g, '');
    return digits.endsWith(tail) || contactDigits.endsWith(tail);
  };

  for (const user of users) {
    const item = {
      id: user.id,
      name: user.displayName || user.username || '',
      username: user.username || '',
      role: user.role,
      phone: normalizeCallPhone(user.phone) || String(user.phone || ''),
      contactPhone: normalizeCallPhone(user.contactPhone) || String(user.contactPhone || ''),
      city: user.city || '',
      company: user.company || '',
      activityField: user.activityField || '',
      photoUrl: user.photoUrl || '',
      nationalId: user.nationalId || '',
      birthDate: user.birthDate || '',
      gender: user.gender || '',
      active: user.active !== false,
      deleted: !!user.deletedAt,
      createdAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : null,
    };
    for (const phone of list) {
      if (!userMatches(user, phone)) continue;
      const bucket = byPhone.get(phone).users;
      if (!bucket.some((u) => u.id === user.id)) bucket.push(item);
    }
  }

  for (const enrollment of enrollments) {
    const digits = String(enrollment.phone || '').replace(/\D/g, '');
    const exactPhone = normalizeCallPhone(enrollment.phone);
    const item = {
      id: enrollment.id,
      name: enrollment.fullName || '',
      phone: exactPhone || String(enrollment.phone || ''),
      courseKey: enrollment.courseKey || '',
      courseTitle: enrollment.courseTitle || '',
      status: enrollment.status,
      actorType: enrollment.actorType || '',
      createdAt: enrollment.createdAt instanceof Date ? enrollment.createdAt.toISOString() : null,
    };
    for (const phone of list) {
      const tail = phone.slice(1);
      if (exactPhone !== phone && !digits.endsWith(tail)) continue;
      const bucket = byPhone.get(phone).enrollments;
      if (!bucket.some((e) => e.id === enrollment.id)) bucket.push(item);
    }
  }

  // گزارش‌های ثبت‌شده در CRM پاسخ‌های فرم برای همان پاسخ‌ها؛ صفحهٔ تماس‌ها باید
  // این گزارش‌ها را هم ببیند تا تماسِ گزارش‌شده «بدون گزارش» نشان داده نشود.
  const responseIds = responseRows.map((row) => row.id);
  const responseLogs = responseIds.length
    ? await prisma.formResponseCall.findMany({
        where: { responseId: { in: responseIds } },
        orderBy: { createdAt: 'desc' },
        take: 600,
        select: {
          id: true, responseId: true, kind: true, result: true, note: true,
          nextFollowUpOn: true, authorName: true, createdAt: true, updatedAt: true,
        },
      }).catch(() => [])
    : [];
  const logsByResponse = new Map();
  for (const log of responseLogs) {
    const bucket = logsByResponse.get(log.responseId) || [];
    if (bucket.length >= 30) continue;
    bucket.push({
      id: log.id,
      responseId: log.responseId,
      kind: log.kind,
      result: log.result,
      note: log.note,
      nextFollowUpOn: log.nextFollowUpOn || null,
      authorName: log.authorName || '',
      createdAt: log.createdAt instanceof Date ? log.createdAt.toISOString() : log.createdAt,
      updatedAt: log.updatedAt instanceof Date ? log.updatedAt.toISOString() : log.updatedAt,
    });
    logsByResponse.set(log.responseId, bucket);
  }

  for (const row of responseRows) {
    const dataText = String(row.dataText || '');
    const matchedPhones = list.filter((candidate) => dataText.includes(candidate));
    if (!matchedPhones.length) continue;
    let data = {};
    try { data = JSON.parse(dataText); } catch { data = {}; }
    const fields = formResponseFields(parseJsonSafe(row.formFields), data);
    const item = {
      id: row.id,
      formId: row.formId,
      formTitle: row.formTitle || 'فرم',
      formSlug: row.formSlug || '',
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : null,
      paymentStatus: row.paymentStatus && row.paymentStatus !== 'none' ? row.paymentStatus : '',
      fields,
      reports: logsByResponse.get(row.id) || [],
    };
    for (const candidate of matchedPhones) {
      const bucket = byPhone.get(candidate).responses;
      if (bucket.length >= 8) continue;
      if (!bucket.some((r) => r.id === row.id)) bucket.push(item);
    }
  }

  return byPhone;
}

// ───────────────────────────── وب‌سرویس تلفنچی ─────────────────────────────

async function telefonchyGet(token, path, { params = null, timeoutMs = 12000 } = {}) {
  const url = new URL(`${TELEFONCHY_API_BASE}${path}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'webservice-token': token },
      cache: 'no-store',
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { json = null; }
    return { httpOk: res.ok, status: res.status, json };
  } catch (err) {
    return { httpOk: false, status: 0, json: null, networkError: err?.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

function apiErrorMessage(result) {
  if (result.networkError === 'timeout') return 'پنل تلفنچی در زمان مجاز پاسخ نداد. کمی بعد دوباره تلاش کنید.';
  if (result.networkError) return 'ارتباط با پنل تلفنچی برقرار نشد. اتصال سرور را بررسی و دوباره تلاش کنید.';
  if (result.status === 401 || result.status === 403) {
    return 'توکن وب‌سرویس پذیرفته نشد. توکن را از پنل تلفنچی دوباره کپی کنید.';
  }
  const message = typeof result.json?.message === 'string' ? result.json.message.trim() : '';
  return message ? `پنل تلفنچی: ${message.slice(0, 200)}` : 'پنل تلفنچی درخواست را نپذیرفت.';
}

function mapServices(json) {
  const raw = Array.isArray(json?.data) ? json.data : [];
  return raw.map((item) => ({
    serviceId: cleanText(item?.service_id, 120),
    trunks: Array.isArray(item?.trunks)
      ? item.trunks.slice(0, 30).map((t) => ({
          id: cleanText(t?.id, 120),
          number: cleanText(t?.number, 64),
        })).filter((t) => t.id || t.number)
      : [],
    extens: Array.isArray(item?.extens)
      ? item.extens.slice(0, 100).map((e) => ({
          number: cleanText(e?.number, 40),
          name: cleanText(e?.name, 120),
        })).filter((e) => e.number)
      : [],
  })).filter((item) => item.serviceId);
}

// فهرست سرویس‌ها، خطوط و داخلی‌های متعلق به توکن را از تلفنچی می‌گیرد.
export async function fetchTelefonchyServices(token) {
  const result = await telefonchyGet(token, '/services');
  if (!result.httpOk || Number(result.json?.code) !== 200 || String(result.json?.status || '').toLowerCase() !== 'ok') {
    return { ok: false, error: apiErrorMessage(result) };
  }
  const services = mapServices(result.json);
  if (!services.length) {
    return { ok: false, error: 'برای این توکن هیچ سرویس فعالی در تلفنچی پیدا نشد.' };
  }
  return { ok: true, services };
}

// تماس سریع: ابتدا داخلیِ اپراتور زنگ می‌خورد و پس از پاسخ، به شمارهٔ مقصد وصل می‌شود.
export async function requestTelefonchySmartCall({ token, serviceId, exten, to }) {
  const result = await telefonchyGet(token, '/smartcall', {
    params: { service_id: serviceId, exten, to },
    timeoutMs: 20000,
  });
  const json = result.json;
  const ok = result.httpOk && Number(json?.code) === 200 && String(json?.status || '').toLowerCase() === 'ok';
  if (!ok) {
    const data = json && typeof json === 'object' ? json.data : null;
    const reason = cleanText(data?.failure_reason, 200);
    return {
      ok: false,
      error: reason ? `تماس سریع برقرار نشد: ${reason}` : apiErrorMessage(result),
    };
  }
  const data = json.data && typeof json.data === 'object' ? json.data : {};
  return {
    ok: true,
    requestId: cleanText(data.request_id, 120),
    callStatus: cleanText(data.call_status, 40),
    caller: cleanText(data.caller, 40),
  };
}
