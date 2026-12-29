import { lettersGuard, prisma, clampText } from '@/lib/lettersServer';
import {
  KIND_LABEL,
  STATUS_LABEL,
  DOC_TYPE_LABEL,
  PRIORITY_LABEL,
  CONFIDENTIALITY_LABEL,
  formatShamsi,
  faDigits,
} from '@/lib/letters';

export const runtime = 'nodejs';

// محافظت از تزریق فرمول در Excel: اگر سلول با = + - @ شروع شود، یک ' قبلش می‌گذاریم.
function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(request) {
  const g = await lettersGuard();
  if (g.error) return g.error;

  const { searchParams } = new URL(request.url);
  const kind = clampText(searchParams.get('kind'), 20);
  const status = clampText(searchParams.get('status'), 30);
  const from = clampText(searchParams.get('from'), 10);
  const to = clampText(searchParams.get('to'), 10);
  const unitId = clampText(searchParams.get('unitId'), 60);
  const q = clampText(searchParams.get('q'), 80);

  const where = {};
  if (kind) where.kind = kind;
  if (status) where.status = status;
  if (from || to) {
    where.letterDate = {};
    if (from) where.letterDate.gte = from;
    if (to) where.letterDate.lte = to;
  }
  if (unitId) where.OR = [{ sourceUnitId: unitId }, { targetUnitId: unitId }];
  if (q) {
    where.AND = [
      {
        OR: [
          { subject: { contains: q, mode: 'insensitive' } },
          { registerNo: { contains: q, mode: 'insensitive' } },
          { indicatorNo: { contains: q, mode: 'insensitive' } },
          { letterNo: { contains: q, mode: 'insensitive' } },
          { senderOrg: { contains: q, mode: 'insensitive' } },
          { recipientOrg: { contains: q, mode: 'insensitive' } },
        ],
      },
    ];
  }

  const rows = await prisma.letter.findMany({
    where,
    orderBy: [{ letterDate: 'desc' }, { createdAt: 'desc' }],
    take: 5000,
    select: {
      registerNo: true, indicatorNo: true, letterNo: true, archiveNo: true,
      kind: true, docType: true, subject: true, status: true, priority: true, confidentiality: true,
      letterDate: true, receivedDate: true, dueDate: true,
      senderName: true, senderOrg: true, recipientName: true, recipientOrg: true,
      counterparty: { select: { name: true } },
      sourceUnit: { select: { name: true } },
      targetUnit: { select: { name: true } },
      createdByName: true, createdAt: true,
      _count: { select: { attachments: true, referrals: true } },
    },
  });

  const header = [
    'شماره ثبت', 'شماره اندیکاتور', 'شماره نامه', 'شماره بایگانی', 'نوع', 'نوع سند', 'موضوع',
    'وضعیت', 'اولویت', 'طبقه‌بندی', 'تاریخ نامه', 'تاریخ دریافت', 'مهلت',
    'فرستنده', 'سازمان فرستنده', 'گیرنده', 'سازمان گیرنده', 'طرف مکاتبه',
    'واحد مبدأ', 'واحد مقصد', 'ثبت‌کننده', 'تعداد پیوست', 'تعداد ارجاع',
  ];

  const lines = [header.map(csvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.registerNo || '', r.indicatorNo || '', r.letterNo || '', r.archiveNo || '',
        KIND_LABEL[r.kind] || r.kind, DOC_TYPE_LABEL[r.docType] || r.docType, r.subject || '',
        STATUS_LABEL[r.status] || r.status, PRIORITY_LABEL[r.priority] || r.priority,
        CONFIDENTIALITY_LABEL[r.confidentiality] || r.confidentiality,
        r.letterDate ? faDigits(formatShamsi(r.letterDate)) : '',
        r.receivedDate ? faDigits(formatShamsi(r.receivedDate)) : '',
        r.dueDate ? faDigits(formatShamsi(r.dueDate)) : '',
        r.senderName || '', r.senderOrg || '', r.recipientName || '', r.recipientOrg || '',
        r.counterparty?.name || '', r.sourceUnit?.name || '', r.targetUnit?.name || '',
        r.createdByName || '', r._count?.attachments ?? 0, r._count?.referrals ?? 0,
      ].map(csvCell).join(','),
    );
  }

  const csv = `\uFEFF${lines.join('\r\n')}\r\n`;
  const filename = `letters-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
