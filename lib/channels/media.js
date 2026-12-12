import { readFile } from 'fs/promises';
import path from 'path';

// عکس کاور خبر باید همان‌طور که در سایت دیده می‌شود به پیام‌رسان‌ها برود؛ نه فقط
// خلاصهٔ متنی. عکس‌ها به‌صورت فایل روی همین سرور هستند، پس به‌جای سپردن نشانی به
// پیام‌رسان (که ممکن است در دسترسش نباشد) خود فایل خوانده و آپلود می‌شود.
const MAX_BYTES = 8 * 1024 * 1024;
const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

function filenameFor(src, type) {
  const base = (String(src).split('?')[0].split('/').pop() || 'cover').replace(/[^A-Za-z0-9._-]/g, '');
  if (/\.(?:jpe?g|png|webp|gif)$/i.test(base)) return base;
  const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg';
  return `${base || 'cover'}.${ext}`;
}

async function fromBuffer(buffer, name, type) {
  if (!buffer?.length || buffer.length > MAX_BYTES) return null;
  return { buffer, filename: name, contentType: type };
}

async function fromRemote(src) {
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const type = String(res.headers.get('content-type') || '').split(';')[0];
    if (!/^image\//i.test(type)) return null;
    return await fromBuffer(Buffer.from(await res.arrayBuffer()), filenameFor(src, type), type);
  } catch {
    return null;
  }
}

async function fromDisk(src) {
  const clean = String(src).replace(/^\/+/, '').split('?')[0];
  // /media/<name> با app/media/[name]/route.js از پوشهٔ uploads سرو می‌شود.
  const candidates = clean.startsWith('media/')
    ? [path.join(process.cwd(), 'uploads', clean.slice('media/'.length))]
    : [
      path.join(process.cwd(), 'public', clean),
      path.join(process.cwd(), 'uploads', path.basename(clean)),
    ];

  for (const file of candidates) {
    const name = path.basename(file);
    if (!SAFE_NAME.test(name) || name.includes('..')) continue;
    try {
      const buffer = await readFile(file);
      const ext = name.split('.').pop()?.toLowerCase() || '';
      const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/jpeg';
      const loaded = await fromBuffer(buffer, name, type);
      if (loaded) return loaded;
    } catch { /* فایل بعدی را امتحان کن */ }
  }
  return null;
}

// بله و روبیکا عکس webp را به‌عنوان عکس قبول نمی‌کنند؛ هر عکس به jpg تبدیل
// می‌شود تا در همهٔ پیام‌رسان‌ها به‌صورت «عکس با کپشن» دیده شود، نه فایل.
async function toJpeg(image) {
  if (image.contentType === 'image/jpeg' && image.filename.endsWith('.jpg')) return image;
  try {
    const sharpModule = await import('sharp');
    const sharp = sharpModule.default || sharpModule;
    const buffer = await sharp(image.buffer, { failOn: 'none' })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82, progressive: true })
      .toBuffer();
    return { buffer, filename: image.filename.replace(/\.[^.]+$/, '') + '.jpg', contentType: 'image/jpeg' };
  } catch {
    return image;
  }
}

export async function loadCoverImage(coverImage) {
  const src = String(coverImage || '').trim();
  if (!src) return null;
  const image = /^https?:\/\//i.test(src) ? await fromRemote(src) : await fromDisk(src);
  if (!image) return null;
  return toJpeg(image);
}
