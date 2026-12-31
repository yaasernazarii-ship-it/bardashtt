import { readFile, stat } from 'fs/promises';
import path from 'path';
import { lettersGuard, prisma, normalizeStoredName, addLetterEvent } from '@/lib/lettersServer';

export const runtime = 'nodejs';

const MIME_BY_EXT = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', tif: 'image/tiff', tiff: 'image/tiff',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
};

// دانلود پیوست فقط برای کاربران دارای دسترسی نامه‌نگاری؛ فایل‌ها در پوشهٔ
// عمومی نیستند و از مسیر /media قابل دسترسی نیستند.
export async function GET(_request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const { id } = await params;

  const attachment = await prisma.letterAttachment.findUnique({
    where: { id },
    select: { id: true, letterId: true, name: true, originalName: true, storedName: true, mime: true, size: true },
  });
  if (!attachment) return Response.json({ ok: false, error: 'پیوست پیدا نشد.' }, { status: 404 });

  const storedName = normalizeStoredName(attachment.storedName);
  if (!storedName) return Response.json({ ok: false, error: 'فایل پیوست معتبر نیست.' }, { status: 404 });

  const filePath = path.join(process.cwd(), 'uploads', 'letters', storedName);
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error('not file');
  } catch {
    return Response.json({ ok: false, error: 'فایل پیوست روی سرور پیدا نشد.' }, { status: 404 });
  }

  let buf;
  try { buf = await readFile(filePath); } catch {
    return Response.json({ ok: false, error: 'خواندن فایل پیوست ناموفق بود.' }, { status: 500 });
  }

  const ext = (storedName.split('.').pop() || '').toLowerCase();
  const mime = attachment.mime || MIME_BY_EXT[ext] || 'application/octet-stream';
  const downloadName = String(attachment.originalName || attachment.name || `attachment.${ext}`).replace(/[\r\n"\\]/g, ' ').slice(0, 200);
  const encoded = encodeURIComponent(downloadName);

  return new Response(buf, {
    status: 200,
    headers: {
      'Content-Type': mime,
      'Content-Length': String(buf.length),
      'Content-Disposition': `attachment; filename*=UTF-8''${encoded}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

// حذف پیوست (سازنده/مدیر کامل یا هر کسی که دسترسی نامه‌نگاری دارد تا زمان ارسال/بایگانی).
export async function DELETE(_request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const { id } = await params;

  const attachment = await prisma.letterAttachment.findUnique({
    where: { id },
    select: { id: true, letterId: true, name: true, storedName: true, letter: { select: { status: true } } },
  });
  if (!attachment) return Response.json({ ok: false, error: 'پیوست پیدا نشد.' }, { status: 404 });
  if (['archived'].includes(attachment.letter.status)) {
    return Response.json({ ok: false, error: 'پیوست نامهٔ بایگانی‌شده قابل حذف نیست.' }, { status: 400 });
  }

  const storedName = normalizeStoredName(attachment.storedName);
  await prisma.$transaction(async (tx) => {
    await tx.letterAttachment.delete({ where: { id } });
    await addLetterEvent(tx, { letterId: attachment.letterId, type: 'attachment', message: `پیوست «${attachment.name}» حذف شد.`, user: g.user });
  });
  if (storedName) {
    const { unlink } = await import('fs/promises');
    await unlink(path.join(process.cwd(), 'uploads', 'letters', storedName)).catch(() => {});
  }
  return Response.json({ ok: true });
}
