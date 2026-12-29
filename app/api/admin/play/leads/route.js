import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { logAction } from '@/lib/audit';
import { csvCell, denyUnless, maskPhone } from '@/lib/play/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUS = ['new', 'contacted', 'consult_requested', 'registered', 'rejected'];
const MAX_ROWS = 5000;

export async function GET(request) {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-leads');
  if (denied) return denied;

  const url = new URL(request.url);
  const q = String(url.searchParams.get('q') || '').trim();
  const status = String(url.searchParams.get('status') || '');
  const format = url.searchParams.get('format');

  const where = {};
  if (STATUS.includes(status)) where.status = status;
  if (q) {
    where.OR = [
      { phone: { contains: q } },
      { name: { contains: q, mode: 'insensitive' } },
    ];
  }

  const leads = await prisma.playLead.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: MAX_ROWS,
  });

  if (format === 'csv') {
    const header = ['شماره', 'نام', 'بازی', 'شاخص', 'تاریخ', 'وضعیت', 'رضایت گزارش', 'رضایت مشاوره', 'رضایت تبلیغات', 'یادداشت'];
    const rows = leads.map((l) => [
      l.phone,
      l.name || '',
      l.gameSlug,
      l.score ?? '',
      new Date(l.createdAt).toISOString().slice(0, 10),
      l.status,
      l.consentReport ? 'بله' : 'خیر',
      l.consentConsult ? 'بله' : 'خیر',
      l.consentMarketing ? 'بله' : 'خیر',
      l.note || '',
    ]);
    const csv = '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    // خروجی شمارهٔ کامل، در گزارش تغییرات با نام کاربر و تعداد ردیف ثبت می‌شود.
    await logAction(user, {
      action: 'play.leads.export',
      targetType: 'PlayLead',
      targetId: null,
      summary: `خروجی CSV سرنخ‌ها — ${rows.length} ردیف`,
    });
    return new Response(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="play-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
        'cache-control': 'no-store',
      },
    });
  }

  return Response.json({
    ok: true,
    leads: leads.map((l) => ({
      id: l.id,
      phone: maskPhone(l.phone),
      name: l.name,
      gameSlug: l.gameSlug,
      score: l.score,
      status: l.status,
      consentReport: l.consentReport,
      consentConsult: l.consentConsult,
      consentMarketing: l.consentMarketing,
      note: l.note,
      createdAt: l.createdAt.toISOString(),
    })),
  });
}

export async function PATCH(request) {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-leads');
  if (denied) return denied;

  let body = {};
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const id = String(body.id || '');
  const lead = await prisma.playLead.findUnique({ where: { id } });
  if (!lead) return Response.json({ ok: false, error: 'سرنخ پیدا نشد.' }, { status: 404 });

  const data = {};
  if (typeof body.note === 'string') data.note = body.note.slice(0, 1000);
  if (STATUS.includes(body.status)) data.status = body.status;

  await prisma.playLead.update({ where: { id }, data });
  await logAction(user, { action: 'play.lead.update', targetType: 'PlayLead', targetId: id, summary: `ویرایش سرنخ ${maskPhone(lead.phone)}` });
  return Response.json({ ok: true });
}

// «تبدیل به درخواست عضویت»: یک SignupRequest پیش‌پر می‌سازد و همان مسیر تأیید
// فعلی طی می‌شود. هیچ ستونی به User یا SignupRequest اضافه نمی‌شود.
export async function POST(request) {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-leads');
  if (denied) return denied;

  let body = {};
  try { body = await request.json(); } catch { body = {}; }

  const id = String(body.id || '');
  const lead = await prisma.playLead.findUnique({ where: { id } });
  if (!lead) return Response.json({ ok: false, error: 'سرنخ پیدا نشد.' }, { status: 404 });

  const existing = await prisma.signupRequest.findFirst({ where: { phone: lead.phone, status: 'pending' } });
  if (existing) {
    return Response.json({ ok: true, signupId: existing.id, existing: true });
  }

  const [firstName, ...rest] = String(lead.name || '').trim().split(/\s+/);
  const signup = await prisma.signupRequest.create({
    data: {
      role: 'student',
      firstName: firstName || 'متقاضی',
      lastName: rest.join(' ') || 'بازی',
      phone: lead.phone,
      adminNote: `از BARDASHT PLAY — شاخص ${lead.score ?? '—'}`,
    },
  });

  await prisma.playLead.update({ where: { id }, data: { status: 'registered' } });
  await logAction(user, { action: 'play.lead.to-signup', targetType: 'PlayLead', targetId: id, summary: `تبدیل سرنخ ${maskPhone(lead.phone)} به درخواست عضویت` });

  return Response.json({ ok: true, signupId: signup.id });
}
