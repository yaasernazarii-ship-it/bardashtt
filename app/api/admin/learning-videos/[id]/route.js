import { readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { logAction } from '@/lib/audit';
import { publishVideoToChannels } from '@/lib/channelVideo';

export const runtime = 'nodejs';

const MAX_CAPTION = 1000;
const text = (value, limit) => (typeof value === 'string' ? value.trim().slice(0, limit) : '');

async function requireManager() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!isManager(user)) return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  return { user };
}

const serialize = (v) => ({ ...v, createdAt: v.createdAt.toISOString(), updatedAt: v.updatedAt.toISOString() });

// ویرایش عنوان/کپشن/ترتیب/انتشار، و ارسال دوباره به کانال‌ها با کلید resend.
export async function PATCH(request, { params }) {
  const auth = await requireManager();
  if (auth.error) return auth.error;
  const { id } = await params;

  let body;
  try { body = await request.json(); }
  catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const video = await prisma.learningVideo.findUnique({ where: { id } });
  if (!video) return Response.json({ ok: false, error: 'ویدئو یافت نشد.' }, { status: 404 });

  if (body.resend) {
    const caption = text(body.caption ?? video.caption, MAX_CAPTION);
    if (!caption) return Response.json({ ok: false, error: 'برای ارسال به کانال، کپشن بنویسید.' }, { status: 400 });
    let buffer;
    try {
      buffer = await readFile(path.join(process.cwd(), 'uploads', path.basename(video.videoUrl)));
    } catch {
      return Response.json({ ok: false, error: 'فایل ویدئو روی سرور پیدا نشد.' }, { status: 404 });
    }
    const ext = path.extname(video.videoUrl).slice(1).toLowerCase();
    const contentType = ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : 'video/mp4';

    const { results, sentFields, errors } = await publishVideoToChannels(
      { buffer, filename: path.basename(video.videoUrl), contentType },
      caption,
    );
    const updated = await prisma.learningVideo.update({
      where: { id },
      data: { caption, ...sentFields, channelError: Object.keys(errors).length ? errors : null },
    });
    await logAction(auth.user, {
      action: 'learningVideo.resend',
      targetType: 'learningVideo',
      targetId: id,
      summary: `ویدئوی آموزشی «${video.title}» دوباره به کانال‌ها ارسال شد (${results.filter((r) => r.ok).length} موفق).`,
    }).catch(() => {});
    return Response.json({ ok: true, video: serialize(updated), channels: results });
  }

  const data = {};
  if (body.title !== undefined) {
    const title = text(body.title, 160);
    if (!title) return Response.json({ ok: false, error: 'عنوان نمی‌تواند خالی باشد.' }, { status: 400 });
    data.title = title;
  }
  if (body.caption !== undefined) data.caption = text(body.caption, MAX_CAPTION) || null;
  if (body.published !== undefined) data.published = !!body.published;
  if (body.sortOrder !== undefined) {
    const n = Number(body.sortOrder);
    if (Number.isFinite(n)) data.sortOrder = Math.round(n);
  }
  if (!Object.keys(data).length) return Response.json({ ok: false, error: 'تغییری ارسال نشده است.' }, { status: 400 });

  const updated = await prisma.learningVideo.update({ where: { id }, data });
  return Response.json({ ok: true, video: serialize(updated) });
}

export async function DELETE(request, { params }) {
  const auth = await requireManager();
  if (auth.error) return auth.error;
  const { id } = await params;

  const video = await prisma.learningVideo.findUnique({ where: { id } });
  if (!video) return Response.json({ ok: false, error: 'ویدئو یافت نشد.' }, { status: 404 });

  await prisma.learningVideo.delete({ where: { id } });
  // فقط فایل‌های خودِ همین بخش پاک می‌شوند؛ نام ساده و پیشوند ثابت کنترل می‌شود.
  const name = path.basename(video.videoUrl);
  if (/^lv-[A-Za-z0-9._-]+$/.test(name)) {
    await unlink(path.join(process.cwd(), 'uploads', name)).catch(() => {});
  }

  await logAction(auth.user, {
    action: 'learningVideo.delete',
    targetType: 'learningVideo',
    targetId: id,
    summary: `ویدئوی آموزشی «${video.title}» حذف شد.`,
  }).catch(() => {});

  return Response.json({ ok: true });
}
