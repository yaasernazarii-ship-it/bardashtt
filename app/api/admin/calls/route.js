import { getSessionUser } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { prisma } from '@/lib/prisma';
import { findPhoneMatches } from '@/lib/telefonchy';

async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!canUsePermission(user, 'calls')) {
    return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  }
  return { user };
}

const DIRECTIONS = new Set(['incoming', 'outgoing']);
const STATUSES = new Set(['ringing', 'hangup']);
const REPORT_STATES = new Set(['none', 'reported']);

function mapReport(r) {
  return {
    id: r.id,
    callId: r.callId,
    kind: r.kind,
    result: r.result,
    note: r.note,
    nextFollowUpOn: r.nextFollowUpOn || null,
    authorName: r.authorName || '',
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function GET(request) {
  const { error } = await guard();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const q = String(searchParams.get('q') || '').trim().slice(0, 60);
  const direction = DIRECTIONS.has(searchParams.get('direction')) ? searchParams.get('direction') : '';
  const status = STATUSES.has(searchParams.get('status')) ? searchParams.get('status') : '';
  const reportState = REPORT_STATES.has(searchParams.get('reportState')) ? searchParams.get('reportState') : '';
  const page = Math.min(Math.max(parseInt(searchParams.get('page') || '1', 10) || 1, 1), 500);
  const pageSize = 40;

  const where = {};
  if (direction) where.direction = direction;
  if (status) where.status = status;
  if (q) {
    const digits = q.replace(/[^\d]/g, '');
    const or = [{ cuid: { contains: q, mode: 'insensitive' } }];
    if (digits.length >= 3) {
      const tail = digits.replace(/^0+/, '').slice(0, 12);
      or.push({ customerPhone: { contains: tail } });
      or.push({ src: { contains: digits } });
      or.push({ dest: { contains: digits } });
    } else {
      or.push({ customerPhone: { contains: q } });
    }
    where.OR = or;
  }

  const rows = await prisma.telefonchyCall.findMany({
    where,
    orderBy: [{ lastEventAt: 'desc' }, { createdAt: 'desc' }],
    select: {
      id: true, cuid: true, serviceId: true, direction: true, src: true, dest: true,
      customerPhone: true, trunkNumber: true, trunkName: true, status: true,
      occurredAt: true, firstEventAt: true, lastEventAt: true, hangupAt: true,
      eventsCount: true, createdAt: true,
      reports: {
        orderBy: { createdAt: 'desc' },
        take: 30,
      },
    },
  });

  const matches = await findPhoneMatches(rows.map((row) => row.customerPhone).filter(Boolean)).catch(() => new Map());

  // گزارش‌های ثبت‌شده در CRM فرم‌ها برای پاسخ‌های تطبیق‌یافته با شمارهٔ تماس.
  // این‌ها گزارش‌های جدای تلفنچی‌اند و فقط خواندنی اینجا نمایش داده می‌شوند.
  const formReportsOf = (match) => {
    const out = [];
    const seen = new Set();
    const responses = Array.isArray(match?.responses) ? match.responses : [];
    for (const resp of responses) {
      const logs = Array.isArray(resp.reports) ? resp.reports : [];
      for (const log of logs) {
        if (!log?.id || seen.has(log.id)) continue;
        seen.add(log.id);
        out.push({
          id: log.id,
          responseId: resp.id,
          formId: resp.formId,
          formTitle: resp.formTitle || 'فرم',
          kind: log.kind,
          result: log.result,
          note: log.note || '',
          nextFollowUpOn: log.nextFollowUpOn || null,
          authorName: log.authorName || '',
          createdAt: log.createdAt,
          updatedAt: log.updatedAt,
        });
      }
    }
    out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return out.slice(0, 40);
  };

  const allCalls = rows.map((row) => {
    const reports = (row.reports || []).map(mapReport);
    const match = (row.customerPhone && matches.get(row.customerPhone)) || null;
    const formReports = formReportsOf(match);
    const merged = [...reports, ...formReports]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const latest = merged[0] || null;
    const hasReport = merged.length > 0;
    return {
      id: row.id,
      cuid: row.cuid,
      direction: row.direction,
      src: row.src,
      dest: row.dest,
      customerPhone: row.customerPhone || '',
      trunkNumber: row.trunkNumber,
      trunkName: row.trunkName,
      status: row.status,
      occurredAt: row.occurredAt ? row.occurredAt.toISOString() : null,
      firstEventAt: row.firstEventAt.toISOString(),
      lastEventAt: row.lastEventAt.toISOString(),
      hangupAt: row.hangupAt ? row.hangupAt.toISOString() : null,
      eventsCount: row.eventsCount,
      reports,
      formReports,
      hasReport,
      reportSummary: latest ? {
        kind: latest.kind,
        result: latest.result,
        nextFollowUpOn: latest.nextFollowUpOn || null,
        createdAt: latest.createdAt instanceof Date ? latest.createdAt.toISOString() : latest.createdAt,
      } : null,
      match,
    };
  });

  const unreportedTotal = allCalls.filter((call) => !call.hasReport).length;
  const filtered = reportState === 'none'
    ? allCalls.filter((call) => !call.hasReport)
    : reportState === 'reported'
      ? allCalls.filter((call) => call.hasReport)
      : allCalls;
  const total = filtered.length;
  const calls = filtered.slice((page - 1) * pageSize, page * pageSize);

  return Response.json({
    ok: true,
    calls,
    total,
    unreportedTotal,
    page,
    pageSize,
    hasMore: page * pageSize < total,
  });
}
