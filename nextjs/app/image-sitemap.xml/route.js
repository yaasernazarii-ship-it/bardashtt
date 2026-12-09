import { loadContent, defaultFor } from '@/lib/siteContent';
import { siteUrl } from '@/lib/siteUrl';

// نقشهٔ تصویر جداگانه برای کارت‌های «حوزه‌های فعالیت» صفحهٔ برداشت سینمای پارس.
// Next.js در نسخهٔ فعلی آرایهٔ images را در sitemap.js نمی‌نویسد، پس این نقشه
// مستقل ساخته شده تا گوگل تصویر بداند هر تصویر به کدام صفحه تعلق دارد.
// سئوی تصویر + کمک به موتورهای هوش مصنوعی برای نسبت‌دادن تصویر به منبع درست.
export const dynamic = 'force-dynamic';

function esc(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function GET() {
  const baseUrl = await siteUrl();
  const pageUrl = `${baseUrl}/cinema-pars`;

  let t = null;
  try { t = await loadContent(); } catch { t = null; }
  const read = (key) => (t && t(key)) || defaultFor(key);

  const images = Array.from({ length: 7 }, (_, i) => {
    const n = i + 1;
    const src = read(`cp.service${n}.image`);
    const title = read(`cp.service${n}.title`);
    const alt = read(`cp.service${n}.imageAlt`);
    if (!src || !src.startsWith('/')) return null;
    return {
      loc: `${baseUrl}${src}`,
      title: title ? `تصویر خدمت ${title}` : '',
      caption: alt || title || '',
    };
  }).filter(Boolean);

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${esc(pageUrl)}</loc>
${images.map((img) => `    <image:image>
      <image:loc>${esc(img.loc)}</image:loc>${img.title ? `\n      <image:title>${esc(img.title)}</image:title>` : ''}${img.caption ? `\n      <image:caption>${esc(img.caption)}</image:caption>` : ''}
    </image:image>`).join('\n')}
  </url>
</urlset>
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
