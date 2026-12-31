import { isLocked, recordFailure } from '@/lib/rateLimit';
import { loadReport } from '@/lib/play/loadReport';
import { clientIp, fail, json } from '@/lib/play/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// گزارش کامل یا ناقص یک اجرا. فقط با توکن امضاشده باز می‌شود.
export async function GET(request, ctx) {
  const ip = clientIp(request);
  const rateKey = `play:result:${ip}`;
  if (await isLocked(rateKey, { max: 90 })) {
    return fail('تعداد درخواست‌ها زیاد بود.', 429, 'rate');
  }
  await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

  const { token } = await ctx.params;
  const data = await loadReport(token);
  if (!data) return fail('این گزارش پیدا نشد.', 404, 'not-found');
  return json({ ok: true, ...data });
}
