import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import PageLayout from '@/components/PageLayout';
import PostCta from '@/components/PostCta';
import { livePostBySlug } from '@/lib/content';
import { aparatEmbedUrl } from '@/lib/aparat';
import { blogCategoryLabel } from '@/lib/blogCategories';
import { articleJsonLd, breadcrumbJsonLd, faqJsonLd, jsonLdScript, seoDescription, seoImageAlt, seoTitle } from '@/lib/seo';
import { siteUrl } from '@/lib/siteUrl';

export const dynamic = 'force-dynamic';

const dateFmt = new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' });

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const post = await livePostBySlug(slug, 'blog');
  if (!post) return { title: 'مطلب یافت نشد' };
  const site = await siteUrl();
  const url = `${site}/blog/${post.slug}`;
  const image = post.coverImage ? `${site}${post.coverImage}` : `${site}/imgg.png`;
  const description = seoDescription(post);
  return {
    title: seoTitle(post.metaTitle || post.title),
    description,
    // برای مطلبِ برداشته‌شده، نسخهٔ اصلی در سایت منبع است.
    alternates: { canonical: url },
    robots: post.sourceUrl ? { index: false, follow: true } : undefined,
    openGraph: {
      type: 'article',
      title: post.title,
      description,
      url,
      images: [{ url: image }],
      publishedTime: new Date(post.publishAt || post.createdAt).toISOString(),
    },
    twitter: { card: 'summary_large_image', title: post.title, description },
  };
}

export default async function BlogPostPage({ params }) {
  const { slug } = await params;
  const post = await livePostBySlug(slug, 'blog');
  if (!post) notFound();
  // مطلبی که از سایت دیگری برداشته شده داخل سایت ما باز نمی‌شود و به منبع می‌رود.
  if (post.sourceUrl) redirect(post.sourceUrl);

  const embed = aparatEmbedUrl(post.aparatUrl);
  const galleryImages = String(post.images || '').split('\n').map((url) => url.trim()).filter(Boolean);
  const contentBlocks = post.body.split('\n').map((s) => s.trim()).filter(Boolean);
  const site = await siteUrl();
  const url = `${site}/blog/${post.slug}`;
  const image = post.coverImage ? `${site}${post.coverImage}` : `${site}/imgg.png`;

  const categoryLabel = post.category ? blogCategoryLabel(post.category) : null;
  const articleLd = {
    ...articleJsonLd({
      title: post.title,
      description: post.metaDescription || post.excerpt,
      url,
      image,
      site,
      isBasedOn: post.sourceReferenceUrl,
      datePublished: post.publishAt || post.createdAt,
      dateModified: post.updatedAt,
    }),
    inLanguage: 'fa-IR',
    isPartOf: { '@type': 'Blog', name: 'مجله برداشت', url: `${site}/blog` },
    articleSection: categoryLabel || 'مجله برداشت',
    keywords: post.tags || undefined,
  };
  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'خانه', url: site },
    { name: 'مجله برداشت', url: `${site}/blog` },
    ...(categoryLabel ? [{ name: categoryLabel, url: `${site}/blog/category/${post.category}` }] : []),
    { name: post.title },
  ]);

  const faqLd = Array.isArray(post.faq) && post.faq.length ? faqJsonLd([{ items: post.faq }]) : null;

  return (
    <PageLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(articleLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(breadcrumbLd)} />
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(faqLd)} />}
      <div className="page-header">
        <div className="page-header__inner">
          <div className="page-header__tag">مجله برداشت</div>
          <h1>{post.title}</h1>
          <p>{dateFmt.format(new Date(post.publishAt || post.createdAt))}</p>
          <div className="breadcrumb">
            <Link href="/">خانه</Link> › <Link href="/blog">مجله برداشت</Link>
            {categoryLabel && <> › <Link href={`/blog/category/${post.category}`}>{categoryLabel}</Link></>}
            {' '}› {post.title}
          </div>
        </div>
      </div>
      <section style={{ background: 'var(--bg)' }}>
        <div className="container container--sm">
          <article className="post-article">
            {post.coverImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="post-article__cover" src={post.coverImage} alt={seoImageAlt(post.imageAlt || post.title)} loading="lazy" decoding="async" />
            )}
            {galleryImages.length > 0 && (
              <div className="post-article__gallery">
                {galleryImages.map((url, index) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={`${url}-${index}`} src={url} alt={`${post.title} — عکس ${index + 1}`} loading="lazy" decoding="async" />
                ))}
              </div>
            )}
            {embed && (
              <div className="post-video">
                <iframe src={embed} title={post.title} allowFullScreen allow="autoplay; fullscreen" />
              </div>
            )}
            {post.audioUrl && (
              <audio src={post.audioUrl} controls preload="none" style={{ width: '100%', margin: '8px 0 20px' }} />
            )}
            {contentBlocks.map((block, i) => {
              if (block.startsWith('### ')) return <h3 key={i}>{block.slice(4)}</h3>;
              if (block.startsWith('## ')) return <h2 key={i}>{block.slice(3)}</h2>;
              return <p key={i} className="post-article__p">{block}</p>;
            })}
            {Array.isArray(post.faq) && post.faq.length > 0 && (
              <section><h2>پرسش‌های متداول</h2>{post.faq.map((item) => <div key={item.q}><h3>{item.q}</h3><p className="post-article__p">{item.a}</p></div>)}</section>
            )}
            <PostCta />
          </article>
          <div style={{ textAlign: 'center', marginTop: 28 }}>
            <Link href="/blog" className="btn btn--ghost">← بازگشت به مجله برداشت</Link>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
