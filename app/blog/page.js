import Link from 'next/link';
import SimplePage from '@/components/SimplePage';
import SectionPosts from '@/components/SectionPosts';
import { loadContent, splitLines } from '@/lib/siteContent';
import { BLOG_CATEGORIES } from '@/lib/blogCategories';
import { pageMetadata } from '@/lib/pageMeta';
import { livePosts } from '@/lib/content';
import { breadcrumbJsonLd, jsonLdScript } from '@/lib/seo';
import { siteUrl } from '@/lib/siteUrl';

export async function generateMetadata() {
  return pageMetadata('blog');
}

export const dynamic = 'force-dynamic';

export default async function BlogPage() {
  const t = await loadContent();
  const site = await siteUrl();
  const posts = await livePosts('blog', { take: 60 });

  // فهرست مقالات به‌صورت ItemList؛ بدون این، موتور جست‌وجو و دستیارهای هوش
  // مصنوعی صفحهٔ مجله را فقط «یک صفحهٔ معمولی» می‌بینند و نمی‌دانند فهرست
  // مطالبی است که می‌توانند به آن‌ها ارجاع بدهند.
  const listLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${site}/blog#collection`,
    name: t('blog.title'),
    description: t('blog.subtitle'),
    url: `${site}/blog`,
    inLanguage: 'fa-IR',
    isPartOf: { '@id': `${site}/#website` },
    publisher: { '@id': `${site}/#organization` },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: posts.length,
      itemListElement: posts.map((post, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${site}/blog/${encodeURIComponent(post.slug)}`,
        name: post.title,
      })),
    },
  };
  const breadcrumbLd = breadcrumbJsonLd([{ name: 'خانه', url: site }, { name: t('blog.title'), url: `${site}/blog` }]);

  return (
    <SimplePage title={t('blog.title')} subtitle={t('blog.subtitle')} tag={t('blog.tag')} slides={splitLines(t('blog.slides'))}>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(listLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(breadcrumbLd)} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 24 }}>
        {BLOG_CATEGORIES.map((c) => (
          <Link key={c.value} href={`/blog/category/${c.value}`} className="pay-chip">{c.label}</Link>
        ))}
      </div>
      <div className="post-list" style={{ marginBottom: 20 }}>
        <Link href="/blog/amoozesh-bazigari-raygan-shoroe" className="post-card">
          <div className="post-card__body">
            <h2 className="post-card__title">آموزش بازیگری رایگان؛ از کجا شروع کنیم؟</h2>
            <p className="post-card__excerpt">
              راهنمای کامل و قدم‌به‌قدم ورود به دنیای بازیگری سینما برای علاقه‌مندانی که می‌خواهند بدون
              هزینه شروع کنند.
            </p>
          </div>
        </Link>
      </div>
      <SectionPosts section="blog" variant="article" hrefBase="/blog" />
    </SimplePage>
  );
}
