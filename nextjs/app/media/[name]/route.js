import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import path from 'path';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';

export const runtime = 'nodejs';

const CONTENT_TYPE = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  weba: 'audio/webm',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
};

// پارس هدر Range. فقط شکل سادهٔ «bytes=start-end» پذیرفته می‌شود که مرورگرها
// و پخش‌کننده‌ها می‌فرستند. خروجی null یعنی کل فایل، 'invalid' یعنی ۴۱۶.
function parseRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!match) return 'invalid';

  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') return 'invalid';

  let start;
  let end;
  if (rawStart === '') {
    // «bytes=-500» یعنی ۵۰۰ بایت آخر.
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === '' ? size - 1 : Number(rawEnd);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return 'invalid';
  return { start, end: Math.min(end, size - 1) };
}

function fileResponse(request, filePath, size, type, cacheControl, extraHeaders = {}) {
  const range = parseRange(request.headers.get('range'), size);

  if (range === 'invalid') {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' },
    });
  }

  // پاسخ کامل با اندازهٔ صریح: بدون Content-Length، پخش‌کنندهٔ اندروید نمی‌داند
  // فایل چقدر است و ویدئو در حالت PWA شروع نمی‌شود.
  if (!range) {
    const stream = Readable.toWeb(createReadStream(filePath));
    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': type,
        'Content-Length': String(size),
        'Accept-Ranges': 'bytes',
        'Cache-Control': cacheControl,
        ...extraHeaders,
      },
    });
  }

  // پاسخ بخشی: همان چیزی که مرورگر برای جست‌وجو در تایم‌لاین و پخش تدریجی می‌خواهد.
  const { start, end } = range;
  const stream = Readable.toWeb(createReadStream(filePath, { start, end }));
  return new Response(stream, {
    status: 206,
    headers: {
      'Content-Type': type,
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': cacheControl,
      ...extraHeaders,
    },
  });
}

export async function GET(request, { params }) {
  const { name } = await params;
  // فقط نام فایل ساده مجاز است (جلوگیری از path traversal)
  if (!/^[A-Za-z0-9._-]+$/.test(name) || name.includes('..')) {
    return new Response('Not found', { status: 404 });
  }
  const ext = name.split('.').pop()?.toLowerCase();
  const type = CONTENT_TYPE[ext];
  if (!type) return new Response('Not found', { status: 404 });

  const intro = name.startsWith('intro-');
  const portfolio = name.startsWith('portfolio-');
  if (intro) {
    const photo = await prisma.resumePhoto.findFirst({
      where: { url: `/media/${name}` },
      select: { approvalStatus: true, resume: { select: { userId: true } } },
    });
    if (!photo) return new Response('Not found', { status: 404 });
    if (photo.approvalStatus !== 'approved') {
      const user = await getSessionUser();
      if (!user || (user.id !== photo.resume.userId && !['admin', 'editor'].includes(user.role))) {
        return new Response('Not found', { status: 404 });
      }
    }
  }
  if (portfolio) {
    const item = await prisma.actorPortfolioItem.findFirst({
      where: { sourceUrl: `/media/${name}` },
      select: { type: true, status: true, resume: { select: { userId: true } } },
    });
    if (!item) return new Response('Not found', { status: 404 });
    if (!((item.type === 'image' || item.type === 'certificate') && item.status === 'approved')) {
      const user = await getSessionUser();
      if (!user || (user.id !== item.resume.userId && !['admin', 'editor'].includes(user.role))) {
        return new Response('Not found', { status: 404 });
      }
    }
  }

  const filePath = path.join(process.cwd(), 'uploads', name);
  let info;
  try {
    info = await stat(filePath);
  } catch {
    return new Response('Not found', { status: 404 });
  }
  if (!info.isFile()) return new Response('Not found', { status: 404 });

  const cacheControl = intro || portfolio ? 'private, no-store' : 'public, max-age=31536000, immutable';

  try {
    return fileResponse(request, filePath, info.size, type, cacheControl);
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
