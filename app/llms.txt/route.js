import { buildLlmsTxt, textResponse } from '@/lib/llms';

// راهنمای فشردهٔ سایت برای دستیارهای هوش مصنوعی.
// محتوا از دیتابیس و رجیستری پنل ساخته می‌شود تا با تغییر سایت هم‌راستا بماند.
export const dynamic = 'force-dynamic';

export async function GET() {
  return textResponse(await buildLlmsTxt());
}
