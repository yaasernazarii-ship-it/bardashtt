import { prisma } from '@/lib/prisma';
import { getSessionUser, isFilmmakerOrManager } from '@/lib/auth';
import SimplePage from '@/components/SimplePage';
import ActorsBank from '@/components/ActorsBank';
import { loadContent, splitLines } from '@/lib/siteContent';
import { pageMetadata } from '@/lib/pageMeta';
import { breadcrumbJsonLd, jsonLdScript } from '@/lib/seo';
import { siteUrl } from '@/lib/siteUrl';

export async function generateMetadata() {
  return pageMetadata('actors');
}

export const dynamic = 'force-dynamic';

export default async function ActorsPage() {
  const user = await getSessionUser();
  const canShortlist = isFilmmakerOrManager(user);

  const [rows, shortlist, t] = await Promise.all([
    prisma.actorResume.findMany({
      where: { isPublic: true },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true, fullName: true, headline: true, city: true,
        user: { select: { photoUrl: true } },
        gender: true, birthYear: true, age: true, heightCm: true, skills: true,
        experience: true, showreelUrl: true,
        photos: { where: { approvalStatus: 'approved' }, orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } },
        portfolioItems: { where: { type: 'certificate', status: 'approved' }, select: { id: true } },
        _count: { select: { videos: true } },
      },
    }),
    canShortlist ? prisma.actorShortlist.findMany({ where: { userId: user.id }, select: { actorId: true } }) : [],
    loadContent(),
  ]);

  // کارت بازیگر فقط به عکس اصلی و «داشتنِ ویدیو» نیاز دارد، نه به کل رسانه‌های رزومه.
  const actors = rows.map(({ photos, user: owner, portfolioItems, _count, ...rest }) => ({
    ...rest,
    photoUrl: owner ? owner.photoUrl || null : photos[0]?.url || null,
    verified: portfolioItems.length > 0,
    hasVideo: _count.videos > 0,
  }));

  const site = await siteUrl();

  // فقط معرفی مجموعه به‌عنوان فهرست رزومه؛ نام و مشخصات تک‌تک بازیگران عمداً در
  // داده ساختاریافته نمی‌آید. آن‌ها هنرجوی واقعی‌اند و فهرست‌کردن‌شان برای
  // خزنده‌ها حریم خصوصی‌شان را بی‌دلیل در معرض دید می‌گذارد؛ همان صفحه برای
  // دیده‌شدن کافی است.
  const actorsLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${site}/actors#page`,
    url: `${site}/actors`,
    name: t('actors.title'),
    description: t('actors.subtitle'),
    inLanguage: 'fa-IR',
    isPartOf: { '@id': `${site}/#website` },
    about: { '@type': 'Thing', name: 'بانک بازیگران برای انتخاب بازیگر' },
    publisher: { '@id': `${site}/#organization` },
    ...(actors.length ? { mainEntity: { '@type': 'ItemList', numberOfItems: actors.length } } : {}),
  };
  const actorsCrumb = breadcrumbJsonLd([{ name: 'خانه', url: site }, { name: t('actors.title'), url: `${site}/actors` }]);

  return (
    <SimplePage title={t('actors.title')} subtitle={t('actors.subtitle')} tag={t('actors.tag')} cta={false} slides={splitLines(t('actors.slides'))}>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(actorsLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(actorsCrumb)} />
      <ActorsBank actors={actors} canShortlist={canShortlist} shortlistIds={shortlist.map((s) => s.actorId)} emptyText={t('actors.empty')} />
    </SimplePage>
  );
}
