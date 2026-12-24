import { BLOG_CATEGORY_VALUES } from '@/lib/blogCategories';
import { livePosts } from '@/lib/content';
import { liveCourses } from '@/lib/onlineCourses';
import { prisma } from '@/lib/prisma';
import { loadContent, defaultFor } from '@/lib/siteContent';
import { siteUrl } from '@/lib/siteUrl';

// نقشهٔ سایت در هر درخواست دوباره از دیتابیس خوانده می‌شود تا مطالبِ تازهٔ پنل
// بدون نیاز به بیلد مجدد بلافاصله برای گوگل قابل کشف باشند؛ همچنین باعث می‌شود
// baseUrl بر اساس دامنهٔ همان درخواست (siteUrl()) ساخته شود، نه یک مقدار ثابت.
export const dynamic = 'force-dynamic';

// صفحات عمومیِ ثابت. صفحات خصوصی/ورود (dashboard، profile، auth) عمداً اینجا نیستند
// چون در robots.txt مسدودند و حضورشان در نقشهٔ سایت خطای «URL مسدودشده» در سرچ‌کنسول می‌سازد.
const staticRoutes = [
  '',
  '/about',
  '/cinema-pars',
  '/cafe',
  '/khane-bardasht',
  '/yaser-nazari',
  '/metod-panj-soal',
  '/ketab-panj-soal',
  '/projects',
  '/courses',
  '/growth-path',
  '/actors',
  '/audition',
  '/blog',
  '/blog/amoozesh-bazigari-raygan-shoroe',
  ...BLOG_CATEGORY_VALUES.map((c) => `/blog/category/${c}`),
  '/certificate',
  '/community',
  '/faq',
  '/gallery',
  '/insurance',
  '/news',
  '/online-learning',
  '/play',
  '/social-responsibility',
  '/register',
  '/verify',
  '/works/output',
  '/works/advertising',
  '/works/resume',
];

// زیربخش‌های مسئولیت اجتماعی که همگی صفحهٔ جزئیاتِ /social-responsibility/[slug] دارند.
const SR_SECTIONS = ['social-responsibility', 'sr-podcast'];

export default async function sitemap() {
  const now = new Date();
  const baseUrl = await siteUrl();

  const staticEntries = staticRoutes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: now,
    changeFrequency: route === '' ? 'weekly' : 'monthly',
    priority: route === '' ? 1 : 0.75,
  }));

  // تصاویر کارت‌های خدمات صفحهٔ برداشت سینمای پارس. ثبتشان در نقشهٔ سایت به گوگل
  // می‌گوید این تصاویر به این صفحه تعلق دارند، پس در جست‌وجوی تصویر و در پاسخ
  // موتورهای هوش مصنوعی به منبع درست نسبت داده می‌شوند. اگر متن‌ها خوانده نشوند،
  // این بخش ساده رد می‌شود و نقشهٔ سایت دست‌نخورده می‌ماند.
  try {
    // مقدار ذخیره‌شده در پنل اگر باشد، وگرنه پیش‌فرض رجیستری. اگر خواندن دیتابیس
    // ممکن نباشد، پیش‌فرض‌ها هم تصاویر درست را می‌دهند و نقشهٔ سایت خالی نمی‌ماند.
    let t = null;
    try { t = await loadContent(); } catch { t = null; }
    const serviceImages = Array.from({ length: 7 }, (_, i) => {
      const key = `cp.service${i + 1}.image`;
      return (t && t(key)) || defaultFor(key);
    })
      .filter((src) => src && src.startsWith('/'))
      .map((src) => `${baseUrl}${src}`);
    if (serviceImages.length) {
      const entry = staticEntries.find((e) => e.url === `${baseUrl}/cinema-pars`);
      if (entry) entry.images = serviceImages;
    }
  } catch {
    // نقشهٔ سایت نباید به خاطر تصاویر ۵۰۰ بدهد.
  }

  // محتوای پویا که ادمین از پنل می‌سازد؛ خودکار وارد نقشهٔ سایت می‌شود تا گوگل تازه‌ها را زود کشف کند.
  // اگر دیتابیس لحظه‌ای پاسخ نداد، نقشهٔ سایت نباید ۵۰۰ بدهد؛ سرچ‌کنسول آن را
  // «Sitemap could not be read» گزارش می‌کند. در این حالت فقط صفحات ثابت برگردانده می‌شوند.
  let blogPosts, newsPosts, srPosts, courses, playGames;
  try {
    [blogPosts, newsPosts, srPosts, courses, playGames] = await Promise.all([
      livePosts('blog', { take: 1000 }),
      livePosts('news', { take: 1000 }),
      prisma.post.findMany({
        where: {
          section: { in: SR_SECTIONS },
          published: true,
          OR: [{ publishAt: null }, { publishAt: { lte: now } }],
        },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      }),
      liveCourses(),
      prisma.playGame.findMany({ where: { status: 'published' }, select: { slug: true, updatedAt: true } }),
    ]);
  } catch {
    return staticEntries;
  }

  // مطلبی که فقط لینک به سایت منبع است صفحهٔ داخلیِ قابل‌ایندکس ندارد و وارد نقشهٔ سایت نمی‌شود.
  const dynamicEntries = [
    ...blogPosts.filter((p) => !p.sourceUrl).map((p) => ({ path: `/blog/${p.slug}`, lastModified: p.updatedAt })),
    ...newsPosts.filter((p) => !p.sourceUrl).map((p) => ({ path: `/news/${p.slug}`, lastModified: p.updatedAt })),
    ...srPosts.filter((p) => !p.sourceUrl).map((p) => ({ path: `/social-responsibility/${p.slug}`, lastModified: p.updatedAt })),
    ...courses.map((c) => ({ path: `/online-learning/${c.slug}`, lastModified: c.updatedAt })),
    ...(playGames || []).map((g) => ({ path: `/play/${g.slug}`, lastModified: g.updatedAt })),
  ].map((e) => ({
    url: `${baseUrl}${e.path}`,
    lastModified: e.lastModified ? new Date(e.lastModified) : now,
    changeFrequency: 'weekly',
    priority: 0.6,
  }));

  return [...staticEntries, ...dynamicEntries];
}
