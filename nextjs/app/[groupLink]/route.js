import { prisma } from '@/lib/prisma';
import { siteUrl } from '@/lib/siteUrl';
import { notFoundHtml } from '@/lib/notFoundHtml';
import { buildLlmsTxt, buildLlmsFullTxt, textResponse } from '@/lib/llms';

export async function GET(request, { params }) {
  const { groupLink } = await params;
  // هر دو راهنمای هوش مصنوعی از یک منبع ساخته می‌شوند تا هرگز با هم اختلاف پیدا نکنند.
  if (groupLink === 'llms' || groupLink === 'llms.txt') {
    return textResponse(await buildLlmsTxt());
  }
  if (groupLink === 'llms-full.txt') {
    return textResponse(await buildLlmsFullTxt());
  }
  const baseUrl = await siteUrl();
  if (!/^c[a-z0-9]{24}$/.test(groupLink)) {
    // این مسیر هر آدرس تک‌بخشیِ ناموجود را می‌گیرد؛ به‌جای بدنهٔ خالی، صفحهٔ
    // ۴۰۴ فارسی سایت برگردانده می‌شود.
    return new Response(notFoundHtml(), {
      status: 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  const [chatGroup, classGroup] = await Promise.all([
    prisma.chatGroup.findUnique({ where: { id: groupLink }, select: { id: true } }),
    prisma.classGroup.findUnique({ where: { id: groupLink }, select: { id: true } }),
  ]);

  if (chatGroup) {
    return Response.redirect(new URL(`/dashboard/groups?g=${encodeURIComponent(groupLink)}`, baseUrl), 307);
  }
  if (classGroup) {
    return Response.redirect(new URL(`/dashboard/schedule?g=${encodeURIComponent(groupLink)}`, baseUrl), 307);
  }
  return Response.redirect(new URL('/dashboard', baseUrl), 307);
}
