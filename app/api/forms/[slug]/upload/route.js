import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { randomBytes } from 'crypto';
import sharp from 'sharp';
import { prisma } from '@/lib/prisma';
import { isLocked, recordFailure } from '@/lib/rateLimit';

export const runtime = 'nodejs';

// آپلود عکس توسط پاسخ‌دهندهٔ فرم عمومی (بدون حساب کاربری).
// محدودیت‌ها سخت‌گیرانه‌اند چون این مسیر عمومی است: فقط فرم منتشرشده‌ای که
// واقعاً فیلد «آپلود عکس» دارد، فقط تصویر، و با سقف حجم و نرخ.
const MAX_BYTES = 8 * 1024 * 1024;
const EXT_BY_TYPE = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function POST(request, { params }) {
  try {
    const { slug } = await params;

    const ip = String(request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '')
      .split(',')[0].trim().slice(0, 64) || 'unknown';
    const rateKey = `form-upload:${slug}:${ip}`;
    if (await isLocked(rateKey, { max: 10 })) {
      return Response.json({ ok: false, error: 'تعداد بارگذاری‌ها زیاد بود. چند دقیقه بعد دوباره تلاش کنید.' }, { status: 429 });
    }

    const form = await prisma.form.findUnique({ where: { slug }, select: { status: true, fields: true } });
    if (!form || form.status !== 'published') {
      return Response.json({ ok: false, error: 'این فرم در دسترس نیست.' }, { status: 404 });
    }
    // فقط فرمی که فیلد عکس دارد اجازهٔ آپلود می‌گیرد؛ وگرنه این مسیر بی‌استفاده می‌ماند.
    const fields = Array.isArray(form.fields) ? form.fields : [];
    if (!fields.some((f) => f && f.type === 'image')) {
      return Response.json({ ok: false, error: 'این فرم فیلد عکس ندارد.' }, { status: 400 });
    }

    const body = await request.formData().catch(() => null);
    const file = body?.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return Response.json({ ok: false, error: 'فایلی انتخاب نشده است.' }, { status: 400 });
    }
    const ext = EXT_BY_TYPE[file.type];
    if (!ext) {
      return Response.json({ ok: false, error: 'فقط عکس jpg، png یا webp مجاز است.' }, { status: 400 });
    }

    let buf = Buffer.from(await file.arrayBuffer());
    if (buf.length > MAX_BYTES) {
      return Response.json({ ok: false, error: 'حجم عکس نباید بیشتر از ۸ مگابایت باشد.' }, { status: 400 });
    }

    // هر عکس به WebP تبدیل می‌شود: حجم کمتر برای کاربرِ موبایل و یکسان‌سازی خروجی.
    // متادیتای عکس (EXIF) هم حذف می‌شود تا موقعیت و اطلاعات دستگاه لو نرود.
    let finalExt = 'webp';
    try {
      buf = await sharp(buf, { failOn: 'none' })
        .rotate()
        .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      finalExt = ext;
    }

    await recordFailure(rateKey, { windowMs: 60 * 60 * 1000 });

    const dir = path.join(process.cwd(), 'uploads');
    await mkdir(dir, { recursive: true });
    // پیشوند form- عمداً انتخاب شده تا مسیر /media برای این فایل‌ها عمومی بماند.
    const name = `form-${Date.now()}-${randomBytes(6).toString('hex')}.${finalExt}`;
    await writeFile(path.join(dir, name), buf);

    return Response.json({ ok: true, url: `/media/${name}` });
  } catch {
    return Response.json({ ok: false, error: 'بارگذاری عکس انجام نشد؛ دوباره تلاش کنید.' }, { status: 500 });
  }
}
