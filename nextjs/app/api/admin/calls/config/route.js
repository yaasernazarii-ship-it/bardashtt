import { getSessionUser } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { prisma } from '@/lib/prisma';
import { logAction } from '@/lib/audit';
import {
  TELEFONCHY_CONFIG_ID,
  getTelefonchyConfig,
  telefonchyWebhookUrl,
  fetchTelefonchyServices,
} from '@/lib/telefonchy';

async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!canUsePermission(user, 'calls')) {
    return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  }
  return { user };
}

function configSummary(config) {
  return {
    tokenSet: !!config.token,
    tokenSource: config.tokenSource, // env | panel | ''
    serviceId: config.serviceId,
    exten: config.exten,
    services: config.services,
    updatedAt: config.updatedAt ? new Date(config.updatedAt).toISOString() : null,
    updatedByName: config.updatedByName || '',
    webhookUrl: telefonchyWebhookUrl(),
  };
}

export async function GET() {
  const { error } = await guard();
  if (error) return error;
  const config = await getTelefonchyConfig();
  return Response.json({ ok: true, config: configSummary(config) });
}

function cleanToken(value) {
  return String(value ?? '').replace(/\s+/g, '').trim().slice(0, 300);
}

// ذخیرهٔ توکن و انتخاب سرویس/داخلی:
// توکن پیش از ذخیره با فراخوانی «فهرست سرویس‌ها» در تلفنچی بررسی می‌شود؛
// اگر تلفنچی نپذیرد، هیچ چیزی ذخیره نمی‌شود. توکن خام هرگز در پاسخ یا لاگ نمی‌آید.
export async function POST(request) {
  const { user, error } = await guard();
  if (error) return error;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return Response.json({ ok: false, error: 'درخواست معتبر نیست.' }, { status: 400 });
  }

  const existing = await prisma.telefonchyConfig
    .findUnique({ where: { id: TELEFONCHY_CONFIG_ID } })
    .catch(() => null);
  const envToken = cleanToken(process.env.TELEFONCHY_WEBSERVICE_TOKEN);
  const typedToken = cleanToken(body.token);

  const token = envToken || typedToken || cleanToken(existing?.token);
  if (!token) {
    return Response.json({ ok: false, error: 'توکن وب‌سرویس تلفنچی را وارد کنید.' }, { status: 400 });
  }

  const verified = await fetchTelefonchyServices(token);
  if (!verified.ok) {
    return Response.json({ ok: false, error: verified.error }, { status: 400 });
  }
  const services = verified.services;

  const wantedServiceId = String(body.serviceId ?? existing?.serviceId ?? '').trim().slice(0, 120);
  const chosenService = services.find((s) => s.serviceId === wantedServiceId) || services[0];

  const wantedExten = String(body.exten ?? existing?.exten ?? '').trim().slice(0, 40);
  let exten = '';
  if (wantedExten && chosenService.extens.some((e) => e.number === wantedExten)) {
    exten = wantedExten;
  } else if (chosenService.extens.length === 1) {
    exten = chosenService.extens[0].number;
  }

  // اگر توکن از متغیر محیطی سرور بیاید، در دیتابیس ذخیره نمی‌شود تا دو نسخه از هم جدا نشوند.
  const tokenToStore = envToken ? '' : (typedToken || cleanToken(existing?.token));

  await prisma.telefonchyConfig.upsert({
    where: { id: TELEFONCHY_CONFIG_ID },
    update: {
      token: tokenToStore,
      serviceId: chosenService.serviceId,
      exten,
      services,
      updatedById: user.id,
      updatedByName: String(user.displayName || user.username || '').slice(0, 120),
    },
    create: {
      id: TELEFONCHY_CONFIG_ID,
      token: tokenToStore,
      serviceId: chosenService.serviceId,
      exten,
      services,
      updatedById: user.id,
      updatedByName: String(user.displayName || user.username || '').slice(0, 120),
    },
  });

  await logAction(user, {
    action: 'telefonchy.config.save',
    targetType: 'telefonchy',
    targetId: chosenService.serviceId,
    summary: `ذخیرهٔ تنظیمات تلفنچی: ${services.length} سرویس، سرویس ${chosenService.serviceId}، داخلی ${exten || 'نامشخص'}`,
  });

  const config = await getTelefonchyConfig();
  return Response.json({ ok: true, config: configSummary(config) });
}
