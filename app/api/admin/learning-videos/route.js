import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { logAction } from '@/lib/audit';
import { publishVideoToChannels, activeVideoChannels } from '@/lib/channelVideo';

export const runtime = 'nodejs';

// سقف حجم عمداً پایین‌تر از سقف بدنهٔ درخواست در next.config.js است تا خطای
// «حجم زیاد» به‌صورت پیام روشن به مدیر برگردد، نه صفحهٔ خطای خام سرور.
const MAX_BYTES = 30 * 1024 * 1024;
const ALLOWED = new Map([
  ['video/mp4', 'mp4'],
  ['video/webm', 'webm'],
  ['video/quicktime', 'mov'],
]);
const MAX_CAPTION = 1000;

const text = (value, limit) => (typeof value === 'string' ? value.trim().slice(0, limit) : '');
const number = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

// فهرست مدیریتی. کپشن اینجا برمی‌گردد چون مدیر برای ویرایش و ارسال دوباره لازمش دارد.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  const videos = await prisma.learningVideo.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }] });
  return Response.json({
    ok: true,
    videos: videos.map((v) => ({ ...v, createdAt: v.createdAt.toISOString(), updatedAt: v.updatedAt.toISOString() })),
    channels: activeVideoChannels(),
  });
}

export async function POST(request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  let form;
  try { form = await request.formData(); }
  catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const file = form.get('file');
  const title = text(form.get('title'), 160);
  const caption = text(form.get('caption'), MAX_CAPTION);
  const publish = String(form.get('publish') || '1') !== '0';
  const width = number(form.get('width'));
  const height = number(form.get('height'));
  const durationSec = number(form.get('duration'));

  if (!title) return Response.json({ ok: false, error: 'عنوان ویدئو الزامی است؛ همین عنوان در سایت دیده می‌شود.' }, { status: 400 });
  if (!file || typeof file.arrayBuffer !== 'function') {
    return Response.json({ ok: false, error: 'فایل ویدئو انتخاب نشده است.' }, { status: 400 });
  }
  const ext = ALLOWED.get(file.type);
  if (!ext) {
    return Response.json({ ok: false, error: 'فقط ویدئوی MP4، WebM یا MOV مجاز است.' }, { status: 400 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!buffer.length) return Response.json({ ok: false, error: 'فایل خالی است.' }, { status: 400 });
  if (buffer.length > MAX_BYTES) {
    return Response.json({ ok: false, error: 'حجم ویدئو نباید بیشتر از ۳۰ مگابایت باشد؛ ویدئوی کوتاه‌تری انتخاب کنید.' }, { status: 400 });
  }

  const dir = path.join(process.cwd(), 'uploads');
  await mkdir(dir, { recursive: true });
  const name = `lv-${Date.now()}-${randomBytes(6).toString('hex')}.${ext}`;
  await writeFile(path.join(dir, name), buffer);

  const last = await prisma.learningVideo.findFirst({ orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } });
  const video = await prisma.learningVideo.create({
    data: {
      title,
      caption: caption || null,
      videoUrl: `/media/${name}`,
      width,
      height,
      durationSec,
      published: publish,
      sortOrder: (last?.sortOrder || 0) + 1,
      createdById: user.id,
    },
  });

  // ارسال به کانال‌ها فقط وقتی ویدئو منتشرشده باشد و کپشنی نوشته شده باشد.
  let channelResults = null;
  if (publish && caption) {
    const { results, sentFields, errors } = await publishVideoToChannels(
      { buffer, filename: name, contentType: file.type },
      caption,
    );
    channelResults = results;
    await prisma.learningVideo.update({
      where: { id: video.id },
      data: { ...sentFields, channelError: Object.keys(errors).length ? errors : null },
    }).catch(() => {});
  }

  await logAction(user, {
    action: 'learningVideo.create',
    targetType: 'learningVideo',
    targetId: video.id,
    summary: `ویدئوی آموزشی «${title}» ثبت شد${channelResults ? ` و به ${channelResults.filter((r) => r.ok).length} کانال ارسال شد` : ''}.`,
  }).catch(() => {});

  return Response.json({
    ok: true,
    video: { ...video, videoUrl: video.videoUrl },
    channels: channelResults,
  });
}
