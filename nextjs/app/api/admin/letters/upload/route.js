import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { randomBytes } from 'crypto';
import { lettersGuard, prisma, addLetterEvent, actorName } from '@/lib/lettersServer';
import { logAction } from '@/lib/audit';

export const runtime = 'nodejs';

const MAX_BYTES = 15 * 1024 * 1024; // 15MB
const EXT_BY_TYPE = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/tiff': 'tif',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/zip': 'zip',
  'application/x-rar-compressed': 'rar',
  'application/vnd.rar': 'rar',
};
// اگر مرورگر نوع MIME را نشناسد، از پسوند فایل استفاده می‌شود.
const EXT_FALLBACK = {
  pdf: 'pdf', jpg: 'jpg', jpeg: 'jpg', png: 'png', webp: 'webp', gif: 'gif', tif: 'tif', tiff: 'tif',
  doc: 'doc', docx: 'docx', xls: 'xls', xlsx: 'xlsx', ppt: 'ppt', pptx: 'pptx', txt: 'txt', csv: 'csv',
  zip: 'zip', rar: 'rar',
};

export async function POST(request) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;

  try {
    const form = await request.formData();
    const letterId = String(form.get('letterId') || '').trim();
    const file = form.get('file');
    if (!letterId) return Response.json({ ok: false, error: 'نامه مشخص نشده است.' }, { status: 400 });
    if (!file || typeof file.arrayBuffer !== 'function') {
      return Response.json({ ok: false, error: 'فایلی انتخاب نشده است.' }, { status: 400 });
    }

    const originalName = String(file.name || 'پیوست').slice(0, 200);
    const extFromName = (originalName.split('.').pop() || '').toLowerCase();
    const ext = EXT_BY_TYPE[file.type] || EXT_FALLBACK[extFromName];
    if (!ext) {
      return Response.json({ ok: false, error: 'این نوع فایل مجاز نیست. فایل‌های pdf، تصویر، word، excel، powerpoint، متن یا zip مجازند.' }, { status: 400 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    if (buf.length === 0) return Response.json({ ok: false, error: 'فایل خالی است.' }, { status: 400 });
    if (buf.length > MAX_BYTES) {
      return Response.json({ ok: false, error: 'حجم فایل نباید بیشتر از ۱۵ مگابایت باشد.' }, { status: 400 });
    }

    const letter = await prisma.letter.findUnique({ where: { id: letterId }, select: { id: true, subject: true } });
    if (!letter) return Response.json({ ok: false, error: 'نامه پیدا نشد.' }, { status: 404 });

    const dir = path.join(process.cwd(), 'uploads', 'letters');
    await mkdir(dir, { recursive: true });
    const storedName = `lt-${Date.now()}-${randomBytes(8).toString('hex')}.${ext}`;
    await writeFile(path.join(dir, storedName), buf, { mode: 0o640 });

    const displayName = String(form.get('name') || '').trim().slice(0, 200) || originalName;

    const attachment = await prisma.$transaction(async (tx) => {
      const created = await tx.letterAttachment.create({
        data: {
          letterId,
          name: displayName,
          originalName,
          storedName,
          mime: file.type || null,
          size: buf.length,
          uploadedById: user.id || null,
          uploadedByName: actorName(user),
        },
      });
      await addLetterEvent(tx, {
        letterId,
        type: 'attachment',
        message: `پیوست «${displayName}» بارگذاری شد.`,
        user,
      });
      await tx.letter.update({ where: { id: letterId }, data: { updatedAt: new Date() } });
      return created;
    });

    await logAction(user, { action: 'letters.attachment.upload', targetType: 'letter', targetId: letterId, summary: `بارگذاری پیوست «${displayName}» برای نامه «${letter.subject}»` });

    return Response.json({
      ok: true,
      attachment: {
        id: attachment.id,
        name: attachment.name,
        originalName: attachment.originalName,
        mime: attachment.mime,
        size: attachment.size,
        uploadedByName: attachment.uploadedByName,
        createdAt: attachment.createdAt,
      },
    }, { status: 201 });
  } catch {
    return Response.json({ ok: false, error: 'بارگذاری فایل ناموفق بود.' }, { status: 500 });
  }
}
