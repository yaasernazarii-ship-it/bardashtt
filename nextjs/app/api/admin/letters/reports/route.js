import { lettersGuard, prisma, clampText } from '@/lib/lettersServer';
import { tehranDateKey, formatRegisterNo } from '@/lib/letters';

export const runtime = 'nodejs';

function monthKeyOf(iso) {
  // iso → «۱۴۰۵-۰۹» با کمک تاریخ شمسی از lib/letters
  return iso ? String(iso).slice(0, 7) : '';
}

export async function GET(request) {
  const g = await lettersGuard();
  if (g.error) return g.error;

  const { searchParams } = new URL(request.url);
  const from = clampText(searchParams.get('from'), 10);
  const to = clampText(searchParams.get('to'), 10);
  const unitId = clampText(searchParams.get('unitId'), 60);

  const where = {};
  if (from || to) {
    where.letterDate = {};
    if (from) where.letterDate.gte = from;
    if (to) where.letterDate.lte = to;
  }
  if (unitId) {
    where.OR = [{ sourceUnitId: unitId }, { targetUnitId: unitId }];
  }

  const today = tehranDateKey();

  const [letters, byKind, byStatus, byDocType, byPriority, units, counterparties, overdueReferrals, openReferrals, pendingSignatures, activeWorkflow, followupsOpen, archivedCount] =
    await Promise.all([
      prisma.letter.findMany({
        where,
        select: { id: true, kind: true, status: true, docType: true, priority: true, letterDate: true, createdAt: true, sourceUnitId: true, targetUnitId: true, counterpartyId: true },
        take: 20000,
      }),
      prisma.letter.groupBy({ by: ['kind'], where, _count: { _all: true } }),
      prisma.letter.groupBy({ by: ['status'], where, _count: { _all: true } }),
      prisma.letter.groupBy({ by: ['docType'], where, _count: { _all: true } }),
      prisma.letter.groupBy({ by: ['priority'], where, _count: { _all: true } }),
      prisma.orgUnit.findMany({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, code: true } }),
      prisma.counterparty.findMany({
        where: { letters: { some: where } },
        orderBy: { letters: { _count: 'desc' } },
        take: 10,
        select: { id: true, name: true, type: true, _count: { select: { letters: { where } } } },
      }),
      prisma.letterReferral.count({ where: { status: { in: ['new', 'seen', 'in_progress'] }, dueDate: { lt: today, not: null } } }),
      prisma.letterReferral.count({ where: { status: { in: ['new', 'seen', 'in_progress'] } } }),
      prisma.letterSignature.count({ where: { status: 'pending' } }),
      prisma.letterWorkflowStep.count({ where: { status: { in: ['pending', 'active'] } } }),
      prisma.letterFollowUp.count({ where: { done: false } }),
      prisma.letter.count({ where: { ...where, status: 'archived' } }),
    ]);

  const unitCount = new Map();
  const monthCount = new Map();
  for (const l of letters) {
    if (l.sourceUnitId) unitCount.set(l.sourceUnitId, (unitCount.get(l.sourceUnitId) || 0) + 1);
    if (l.targetUnitId && l.targetUnitId !== l.sourceUnitId) unitCount.set(l.targetUnitId, (unitCount.get(l.targetUnitId) || 0) + 1);
    const key = monthKeyOf(l.letterDate || (l.createdAt ? new Date(l.createdAt).toISOString().slice(0, 10) : ''));
    if (key) monthCount.set(key, (monthCount.get(key) || 0) + 1);
  }

  const unitStats = units
    .map((u) => ({ id: u.id, name: u.name, code: u.code || '', count: unitCount.get(u.id) || 0 }))
    .filter((u) => u.count > 0)
    .sort((a, b) => b.count - a.count);

  const monthly = [...monthCount.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .slice(-12)
    .map(([key, count]) => ({ key, count }));

  const total = letters.length;
  const answered = letters.filter((l) => l.status === 'answered').length;
  const dispatched = letters.filter((l) => ['dispatched', 'answered', 'archived'].includes(l.status)).length;

  return Response.json({
    ok: true,
    today,
    total,
    byKind: byKind.map((r) => ({ key: r.kind, count: r._count._all })),
    byStatus: byStatus.map((r) => ({ key: r.status, count: r._count._all })),
    byDocType: byDocType.map((r) => ({ key: r.docType, count: r._count._all })),
    byPriority: byPriority.map((r) => ({ key: r.priority, count: r._count._all })),
    unitStats,
    counterparties: counterparties.map((c) => ({ id: c.id, name: c.name, type: c.type, count: c._count.letters })),
    monthly,
    alerts: {
      overdueReferrals,
      openReferrals,
      pendingSignatures,
      activeWorkflow,
      followupsOpen,
      archivedCount,
    },
    rates: {
      answeredRate: total ? Math.round((answered / total) * 100) : 0,
      dispatchedRate: total ? Math.round((dispatched / total) * 100) : 0,
    },
  });
}
