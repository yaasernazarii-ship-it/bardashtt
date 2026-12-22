import hashlib
import json
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone
from io import BytesIO
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse

import feedparser
import httpx
import psycopg
from bs4 import BeautifulSoup
from PIL import Image

from . import rewrite
from .blog_seed import EVERGREEN_ARTICLES
from .config import ARTICLE_API_URL, AUTO_PUBLISH, BLOG_EVERGREEN_ENABLED, DATABASE_URL, GAPGPT_API_KEY, GAPGPT_BASE_URL, GAPGPT_MODEL, PUBLISH_BACKLOG_HOURS, PUBLISH_SPACING_MINUTES, UPLOADS_DIR, USE_AI, VERIFIED_BRAND_NOTES
from .prompts import CATEGORIES, blog_prompt, news_prompt

MAX_ARTICLE_CHARS = 18000
LOCAL_BODY_MAX_CHARS = 12000
# مقاله‌های مجله ساختار سرتیتر و پانویس دارند و کامل‌تر از خبرند؛ سقف بدنه
# بزرگ‌تر است ولی هنوز زیر سقف validate_generated (۲۰۰۰۰) می‌ماند.
BLOG_BODY_MAX_CHARS = 15000
DEFAULT_IMAGE_ALT = 'تصویر مرتبط با خدمات آموزشی و هنری خانه برداشت'

# کادرهای حاشیه‌ای داخل صفحهٔ خبر (اخبار مرتبط، برچسب، اشتراک‌گذاری، نظر)
# که نباید وارد متن مطلب شوند.
NOISE_SELECTORS = (
    '.related-items', '.related-news', '.news-related', '.item-boxes2',
    '.item-boxes', '.tags', '.tag-list', '.item-tags', '.breadcrumb',
    '.comment-form', '.comments', '.item-sharing', '.item-footer',
    '.item-code', '.item-nav', '.item-path',
    '.related-posts', '.related-articles', '.yarpp-related', '.jp-relatedposts',
    '.post-navigation', '.sharedaddy',
)

# پیشوندهای نشانی سایت‌های مجله که صفحهٔ مقاله نیستند (دسته، برچسب، صفحه‌بندی…)
BLOG_NON_ARTICLE_PREFIXES = (
    '/category/', '/tag/', '/author/', '/page/', '/feed/', '/wp-', '/shop/',
    '/cart/', '/my-account/', '/contact/', '/about/', '/privacy/', '/terms/',
    '/search/', '/newsletter', '/sitemap',
)

# پسوندهای نام سایت/خبرگزاری که در عنوان صفحهٔ منبع می‌آید و در عنوان مطلب لازم نیست.
TITLE_SUFFIX = re.compile(
    r'\s*[-–—|]\s*(?:خبرگزاری\s*)?(?:ایسنا|ایرنا|مهرنیوز|مهر|سینماپرس|ISNA|IRNA|Mehr News(?: Agency)?|CinemaPress)\s*$',
    re.IGNORECASE,
)
PA_WORD = re.compile(r'\s+')
NEWS_AGENCIES = {'ایسنا', 'ایرنا', 'مهر', 'سینماپرس'}


def as_utc(value):
    """ستون publishAt بدون منطقهٔ زمانی و به وقت UTC ذخیره می‌شود."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def to_db_utc(value):
    """زمان آگاه از منطقه را برای ستون timestamp بدون منطقه به UTC تبدیل می‌کند."""
    return as_utc(value).replace(tzinfo=None)


def clip_text(value, limit):
    """متن را در مرز کلمه و تا سقف کاراکتر مشخص کوتاه می‌کند."""
    text = PA_WORD.sub(' ', value or '').strip()
    if len(text) <= limit:
        return text
    cut = text[:limit - 1]
    if ' ' in cut:
        cut = cut.rsplit(' ', 1)[0]
    return cut.rstrip('،,.;؛:') + '…'


def clean_source_title(value):
    return TITLE_SUFFIX.sub('', PA_WORD.sub(' ', value or '').strip()).strip()


def attribution_name(source_name):
    """نام خبرگزاری برای جملهٔ «به نقل از»؛ پسوند بخش‌های تخصصی حذف می‌شود."""
    base = source_name.split(' - ')[0].strip()
    return f'خبرگزاری {base}' if base in NEWS_AGENCIES else base


def url_digests(url):
    """هش‌های یکتا‌سازی نشانی خبر؛ درصدگذاری متفاوتِ یک نشانی را یکی می‌کند.

    هش قدیمی (نشانی خام) هم برگردانده می‌شود تا ردیف‌های قبلی پایگاه داده
    همچنان شناسایی شوند و خبرِ منتشرشده دوباره ثبت نشود.
    """
    raw = url or ''
    digests = [hashlib.sha256(unquote(raw).strip().encode()).hexdigest()]
    legacy = hashlib.sha256(raw.encode()).hexdigest()
    if legacy not in digests:
        digests.append(legacy)
    return digests


def build_local_article(source, title, text, url):
    """مطلب سایت را بدون سرویس هوش مصنوعی و با بازنویسی قاعده‌محور می‌سازد.

    ماژول rewrite نویسه‌ها و فاصله‌گذاری را یکسان می‌کند، عبارت‌های خبرگزاری و
    بخش‌های تکراری را کنار می‌گذارد و فقط در بخش روایت به فعل‌ها و پیوندواژه‌ها
    تنوع می‌دهد؛ نقل‌قول‌ها دست‌نخورده می‌مانند. ارجاع و پیوند منبع در پایان
    بدنه می‌آید و FAQ خالی است چون پرسش‌وپاسخ ساختگی نباید اضافه شود.
    """
    return rewrite.build_local_article(
        source.name,
        attribution_name(source.name),
        clean_source_title(title),
        text,
        url,
        LOCAL_BODY_MAX_CHARS,
    )


def build_local_blog_article(source, title, blocks, url, source_categories=()):
    """مقالهٔ مجله را بدون سرویس هوش مصنوعی از ساختار صفحهٔ منبع فارسی می‌سازد.

    سرتیترها، فهرست‌ها و پرسش‌های رایج منبع حفظ می‌شوند و دسته و برچسب‌ها از
    کلیدواژه‌های تیتر و سرتیترها تعیین می‌شوند؛ ارجاع و پیوند منبع در پایان
    بدنه می‌آید. اگر هیچ کلیدواژه‌ای دسته را مشخص نکند، دستهٔ پیشنهادی منبع
    (در صورت تنظیم) به‌کار می‌رود.
    """
    return rewrite.build_local_blog_article(
        source.name,
        clean_source_title(title),
        blocks,
        url,
        BLOG_BODY_MAX_CHARS,
        source_categories=source_categories,
        category_hint=getattr(source, 'category', None),
    )


EVERGREEN_SOURCE_NAME = 'مجله برداشت'
EVERGREEN_URL_BASE = 'https://bardashtt.ir/blog/category/'


def evergreen_digest(slug):
    """هش یکتای مقالهٔ آمادهٔ مجله برای جلوگیری از انتشار دوباره."""
    return hashlib.sha256(f'evergreen:{slug}'.encode()).hexdigest()


def build_evergreen_blog_article(article):
    """قرارداد Post را از مقالهٔ آمادهٔ موضوعی مجله می‌سازد."""
    title = (article.get('title') or '').strip()
    return {
        'title': title,
        'slug': (article.get('slug') or '').strip(),
        'meta_title': (article.get('meta_title') or title).strip(),
        'meta_description': (article.get('meta_description') or '').strip(),
        'excerpt': (article.get('excerpt') or '').strip(),
        'image_alt': (article.get('image_alt') or title).strip(),
        'body': (article.get('body') or '').strip(),
        'faq': [{'q': str(entry.get('q', '')), 'a': str(entry.get('a', ''))} for entry in (article.get('faq') or []) if isinstance(entry, dict)],
        'tags': [tag for tag in (article.get('tags') or []) if isinstance(tag, str)],
        'category': article.get('category'),
    }


class AiQuotaError(RuntimeError):
    """اعتبار یا دسترسی سرویس هوش مصنوعی تمام شده است.

    این خطا با خطای معمولیِ یک مقاله فرق دارد: تا وقتی اعتبار شارژ نشود، هر
    درخواست بعدی هم شکست می‌خورد. پس پردازش باید همان‌جا متوقف شود، نه اینکه
    برای هر مقالهٔ بعدی دوباره تلاش کند و صدها درخواست بی‌نتیجه بفرستد.
    """


QUOTA_HINTS = ('insufficient balance', 'insufficient_quota', 'quota', 'balance', 'credit')


class PublishBacklogFull(RuntimeError):
    """صف انتشار زمان‌بندی‌شده تا سقف مجاز پر است؛ مطلب جدیدی زمان‌بندی نمی‌شود."""


def slugify(value):
    slug = re.sub(r'[^a-z0-9آ-ی]+', '-', value.lower()).strip('-')
    if len(slug) < 3:
        raise ValueError('اسلاگ معتبر نیست.')
    return slug[:80]


def is_article_url(source, section, url):
    parsed = urlparse(url)
    host = (parsed.hostname or '').lower()
    path = parsed.path.rstrip('/')
    if section == 'news':
        return path.startswith('/news/')
    if host.endswith('backstage.com'):
        return path.startswith('/magazine/article/')
    if host.endswith('studiobinder.com'):
        return path.startswith('/blog/')
    if section != 'blog' or parsed.query or (path + '/').startswith(BLOG_NON_ARTICLE_PREFIXES):
        return False
    # سایت‌هایی که مسیر مقاله‌شان چندبخشی است (مثل /cinema/film-introduction/slug/)
    # فقط زیر پیشوندهای تعیین‌شدهٔ همان منبع پذیرفته می‌شوند؛ مسیر خودِ دسته
    # (یک بخش کمتر) مقاله حساب نمی‌شود.
    prefixes = getattr(source, 'path_prefixes', ()) or ()
    if prefixes:
        for prefix in prefixes:
            base = prefix.rstrip('/')
            if not path.startswith(f'{base}/'):
                continue
            if '/' in path[len(base) + 1:]:
                return True
        return False
    # سایت‌های مجلهٔ فارسی (وردپرس با پیوند یک‌بخشی مثل /emotional-dependency/)
    segments = [part for part in path.split('/') if part]
    return len(segments) == 1


class ContentWorker:
    def __init__(self):
        self.client = httpx.Client(timeout=30, follow_redirects=True, headers={'User-Agent': 'BardashtContentWorker/1.0'})
        self.db = psycopg.connect(DATABASE_URL)

    def close(self):
        self.client.close()
        self.db.close()

    def run_source(self, source, section, max_items=None):
        response = self.client.get(source.url)
        response.raise_for_status()
        if not source.permits(str(response.url)):
            raise ValueError('نشانی فهرست منبع خارج از دامنهٔ مجاز است.')
        feed = feedparser.parse(response.content)
        entries = [(entry.get('link', ''), entry.get('title', '')) for entry in feed.entries]
        if not entries:
            soup = BeautifulSoup(response.text, 'html.parser')
            entries = []
            for link in soup.find_all('a', href=True):
                url = urljoin(str(response.url), link['href'])
                title = link.get_text(' ', strip=True)
                if (
                    source.permits(url)
                    and is_article_url(source, section, url)
                    and url != str(response.url)
                    and len(title) >= 15
                    and '?' not in url
                    and '#' not in url
                ):
                    entries.append((url, title))
        imported = 0
        for url, title in entries[:20]:
            if max_items is not None and imported >= max_items:
                break
            if not source.permits(url) or not is_article_url(source, section, url):
                continue
            try:
                if self.import_entry(source, section, url, title):
                    imported += 1
            except PublishBacklogFull:
                raise
            except AiQuotaError as error:
                # مقاله را «ناموفق» علامت می‌زنیم تا بعد از شارژ اعتبار دوباره
                # پردازش شود، بعد کل منبع را رها می‌کنیم.
                self.record_failure(source.name, section, url, str(error))
                raise
            except Exception as error:
                self.record_failure(source.name, section, url, str(error))
        return imported

    def queued_publish_end(self):
        """دورترین زمان انتشار صف‌شده یا None اگر صفی نباشد."""
        with self.db.cursor() as cursor:
            cursor.execute('SELECT MAX("publishAt") FROM "Post" WHERE "published" = true AND "publishAt" >= NOW()')
            value = cursor.fetchone()[0]
            return as_utc(value) if value is not None else None

    def free_publish_slots(self):
        """چند مطلب دیگر در سقف صف انتشار جا می‌شود؛ None یعنی محدودیتی نیست."""
        if not AUTO_PUBLISH or PUBLISH_BACKLOG_HOURS <= 0:
            return None
        now = datetime.now(timezone.utc)
        end = self.queued_publish_end() or now
        free_minutes = PUBLISH_BACKLOG_HOURS * 60 - max(0.0, (end - now).total_seconds() / 60)
        if free_minutes < PUBLISH_SPACING_MINUTES:
            return 0
        return int(free_minutes // PUBLISH_SPACING_MINUTES)

    def import_entry(self, source, section, url, fallback_title):
        digests = url_digests(url)
        digest = digests[0]
        item_hash = digest
        if self.free_publish_slots() == 0:
            raise PublishBacklogFull('صف انتشار تا سقف مجاز پر است؛ اجرای بعدی ادامه می‌دهد.')
        with self.db.cursor() as cursor:
            placeholders = ', '.join(['%s'] * len(digests))
            cursor.execute(f'SELECT "status", "sourceHash" FROM "ContentAutomationItem" WHERE "sourceHash" IN ({placeholders})', tuple(digests))
            rows = cursor.fetchall()
            if any(row[0] != 'failed' for row in rows):
                return False
            if rows:
                item_hash = next((row[1] for row in rows if row[1] == digest), rows[0][1])
                cursor.execute('UPDATE "ContentAutomationItem" SET "status" = %s, "error" = NULL, "updatedAt" = NOW() WHERE "sourceHash" = %s', ('processing', item_hash))
            else:
                cursor.execute('INSERT INTO "ContentAutomationItem" ("id", "sourceHash", "sourceName", "sourceUrl", "section", "status", "createdAt", "updatedAt") VALUES (%s, %s, %s, %s, %s, %s, NOW(), NOW())', (self.cuid(), digest, source.name, url, section, 'processing'))
            self.db.commit()

        if USE_AI:
            title, article, image_url = self.fetch_article(source, url, fallback_title)
            messages = news_prompt(source.name, article) if section == 'news' else blog_prompt(source.name, article)
            generated = self.generate_with_article_api(section, source.name, url, title, article, messages)
        elif section == 'blog':
            title, blocks, image_url, source_categories = self.fetch_article_blocks(source, url, fallback_title)
            generated = build_local_blog_article(source, title, blocks, url, source_categories)
        else:
            title, article, image_url = self.fetch_article(source, url, fallback_title)
            generated = build_local_article(source, title, article, url)
        if not isinstance(generated.get('image_alt'), str) or not generated['image_alt'].strip():
            generated['image_alt'] = DEFAULT_IMAGE_ALT
        self.validate_generated(generated, section)
        cover = self.download_image(source, image_url, digest) if image_url else None
        self.store_post(generated, section, source.name, url, digest, item_hash, cover)
        return True

    def blog_coverage(self):
        """آخرین زمان انتشار هر دسته و هر منبع مجله برای چرخش عادلانهٔ موضوع‌ها."""
        with self.db.cursor() as cursor:
            cursor.execute(
                'SELECT category, MAX(COALESCE("publishAt", "createdAt")) FROM "Post" '
                'WHERE section = %s AND published = true AND category IS NOT NULL GROUP BY category',
                ('blog',),
            )
            categories = {key: as_utc(value) for key, value in cursor.fetchall() if value is not None}
            cursor.execute(
                'SELECT "sourceName", MAX(COALESCE("publishAt", "createdAt")) FROM "Post" '
                'WHERE section = %s AND "sourceName" IS NOT NULL GROUP BY "sourceName"',
                ('blog',),
            )
            sources = {key: as_utc(value) for key, value in cursor.fetchall() if value is not None}
        return categories, sources

    def blog_evergreen_candidates(self):
        """مقاله‌های آمادهٔ موضوعی مجله که هنوز در سایت منتشر نشده‌اند."""
        if not BLOG_EVERGREEN_ENABLED:
            return []
        articles = []
        for article in EVERGREEN_ARTICLES:
            if not isinstance(article, dict) or article.get('category') not in CATEGORIES or not article.get('slug') or not article.get('title'):
                logging.warning('مقالهٔ آمادهٔ مجله نامعتبر کنار گذاشته شد.')
                continue
            articles.append(article)
        if not articles:
            return []
        digests = [evergreen_digest(article['slug']) for article in articles]
        with self.db.cursor() as cursor:
            cursor.execute(
                'SELECT "sourceHash" FROM "ContentAutomationItem" WHERE "sourceHash" = ANY(%s) AND "status" <> %s',
                (digests, 'failed'),
            )
            used = {row[0] for row in cursor.fetchall()}
        return [article for article, digest in zip(articles, digests) if digest not in used]

    def import_evergreen(self, article):
        """مقالهٔ آمادهٔ موضوعی مجله را (بدون منبع بیرونی) در صف انتشار می‌گذارد."""
        digest = evergreen_digest(article['slug'])
        url = f"{EVERGREEN_URL_BASE}{article['category']}"
        if self.free_publish_slots() == 0:
            raise PublishBacklogFull('صف انتشار تا سقف مجاز پر است؛ اجرای بعدی ادامه می‌دهد.')
        with self.db.cursor() as cursor:
            cursor.execute('SELECT "status" FROM "ContentAutomationItem" WHERE "sourceHash" = %s', (digest,))
            row = cursor.fetchone()
            if row and row[0] != 'failed':
                return False
            if row:
                cursor.execute('UPDATE "ContentAutomationItem" SET "status" = %s, "error" = NULL, "updatedAt" = NOW() WHERE "sourceHash" = %s', ('processing', digest))
            else:
                cursor.execute(
                    'INSERT INTO "ContentAutomationItem" ("id", "sourceHash", "sourceName", "sourceUrl", "section", "status", "createdAt", "updatedAt") VALUES (%s, %s, %s, %s, %s, %s, NOW(), NOW())',
                    (self.cuid(), digest, EVERGREEN_SOURCE_NAME, url, 'blog', 'processing'),
                )
            self.db.commit()
        try:
            generated = build_evergreen_blog_article(article)
            self.validate_generated(generated, 'blog')
        except Exception as error:
            with self.db.cursor() as cursor:
                cursor.execute('UPDATE "ContentAutomationItem" SET "status" = %s, "error" = %s, "updatedAt" = NOW() WHERE "sourceHash" = %s', ('failed', str(error)[:1000], digest))
            self.db.commit()
            raise
        # مقالهٔ آماده از خودِ مجله است؛ ارجاع بیرونی (sourceReferenceUrl) ندارد.
        self.store_post(generated, 'blog', EVERGREEN_SOURCE_NAME, None, digest, digest, None)
        return True

    def store_post(self, generated, section, source_name, source_reference_url, digest, item_hash, cover):
        """ردیف Post را می‌سازد و ورودی رهگیری را به آن وصل می‌کند."""
        post_id = self.cuid()
        slug = f"{slugify(generated['slug'])}-{digest[:8]}"
        tags = generated.get('tags', []) if section == 'blog' else []
        tags = ', '.join(tag.strip() for tag in tags if isinstance(tag, str) and tag.strip())[:500]
        publish_at = None
        if AUTO_PUBLISH:
            with self.db.cursor() as cursor:
                cursor.execute('SELECT MAX("publishAt") FROM "Post" WHERE "published" = true AND "publishAt" >= NOW()')
                last_publish_at = cursor.fetchone()[0]
            last_publish_at = as_utc(last_publish_at) if last_publish_at is not None else None
            publish_at = to_db_utc(max(datetime.now(timezone.utc), last_publish_at or datetime.now(timezone.utc)) + timedelta(minutes=PUBLISH_SPACING_MINUTES))
        with self.db.cursor() as cursor:
            cursor.execute(
                'INSERT INTO "Post" ("id", "title", "slug", "section", "category", "excerpt", "metaTitle", "metaDescription", "tags", "body", "coverImage", "imageAlt", "sourceName", "sourceReferenceUrl", "faq", "published", "publishAt", "createdAt", "updatedAt") VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW())',
                (post_id, generated['title'], slug, section, generated.get('category') if section == 'blog' else None, generated['excerpt'], generated['meta_title'], generated['meta_description'], tags or None, generated['body'], cover, generated['image_alt'], source_name, source_reference_url, json.dumps(generated['faq'], ensure_ascii=False), AUTO_PUBLISH, publish_at),
            )
            cursor.execute('UPDATE "ContentAutomationItem" SET "postId" = %s, "status" = %s, "updatedAt" = NOW() WHERE "sourceHash" = %s', (post_id, 'published' if AUTO_PUBLISH else 'draft', item_hash))
        self.db.commit()

    def _fetch_html(self, source, url):
        """صفحهٔ مطلب را می‌گیرد و بخش‌های تکراری/پیمایشی آن را حذف می‌کند."""
        response = self.client.get(url)
        response.raise_for_status()
        if not source.permits(str(response.url)):
            raise ValueError('آدرس نهایی خارج از دامنهٔ مجاز منبع است.')
        soup = BeautifulSoup(response.text, 'html.parser')
        for element in soup(['script', 'style', 'nav', 'footer', 'aside', 'form']):
            element.decompose()
        og_title = soup.find('meta', property='og:title')
        title = (
            (og_title.get('content') if og_title else None)
            or (soup.title.string if soup.title else None)
            or ''
        ).strip()
        image = (soup.find('meta', property='og:image') or {}).get('content')
        main = soup.find('main')
        categories = []
        if main is not None:
            categories = [name[len('category-'):] for name in (main.get('class') or []) if name.startswith('category-')]
        body = soup.find('article') or main or soup.body
        for selector in NOISE_SELECTORS:
            for element in body.select(selector):
                element.decompose()
        return title, image, body, categories

    def fetch_article(self, source, url, fallback_title):
        title, image, body, _ = self._fetch_html(source, url)
        title = title or fallback_title
        paragraphs = [node.get_text(' ', strip=True) for node in body.find_all(['p', 'h2', 'h3', 'li'])]
        text = '\n'.join(part for part in paragraphs if len(part) > 30)[:MAX_ARTICLE_CHARS]
        if len(text) < 300:
            raise ValueError('متن کافی از منبع استخراج نشد.')
        return title, text, urljoin(url, image) if image else None

    def fetch_article_blocks(self, source, url, fallback_title):
        """متن مطلب را با حفظ نوع بلوک‌ها (سرتیتر، پاراگراف، مورد فهرست) برمی‌گرداند."""
        title, image, body, categories = self._fetch_html(source, url)
        title = title or fallback_title
        for element in body.select('details'):
            element.decompose()
        blocks = []
        for node in body.find_all(['h2', 'h3', 'p', 'li']):
            if node.find_parent(['li', 'p', 'h2', 'h3']):
                continue
            blocks.append((node.name, node.get_text(' ', strip=True)))
        if len(' '.join(text for _, text in blocks)) < 300:
            raise ValueError('متن کافی از منبع استخراج نشد.')
        return title, blocks, urljoin(url, image) if image else None, categories

    def generate_with_article_api(self, section, source_name, source_url, title, article, fallback_messages):
        payload = {
            'content_type': 'news_analysis' if section == 'news' else 'educational_guide',
            'topic': title[:150],
            'focus_keyword': title[:80],
            'verified_brand_notes': VERIFIED_BRAND_NOTES or None,
            'allowed_categories': list(CATEGORIES) if section == 'blog' else [],
        }
        if section == 'news':
            payload['news_context'] = {
                'source_name': source_name,
                'source_url': source_url,
                'raw_news_summary': article,
            }
        else:
            payload['news_context'] = None

        try:
            response = self.client.post(ARTICLE_API_URL, json=payload)
            response.raise_for_status()
            return self.adapt_article_response(response.json(), section)
        except Exception as error:
            logging.warning('سرویس مقاله در دسترس نبود؛ از موتور قبلی استفاده شد: %s', error)
            return self.generate(fallback_messages)

    @staticmethod
    def adapt_article_response(article, section):
        body = article.get('content_markdown', '').strip()
        title = article.get('title', '').strip()
        meta_description = article.get('meta_description', '').strip()
        slug = article.get('slug', '').strip()
        faq_items = article.get('faq_items', [])
        faq = [{'q': item.get('question', '').strip(), 'a': item.get('answer', '').strip()} for item in faq_items if isinstance(item, dict)]
        excerpt = re.sub(r'[#*_>`]', '', body).replace('\n', ' ').strip()[:300]
        result = {
            'title': title,
            'slug': slug,
            'meta_title': title[:40],
            'meta_description': meta_description,
            'excerpt': excerpt,
            'image_alt': DEFAULT_IMAGE_ALT,
            'body': body,
            'faq': faq,
            'tags': article.get('tags', []),
            'category': article.get('category'),
        }
        if section == 'blog' and result['category'] not in CATEGORIES:
            raise ValueError('دسته‌بندی خروجی سرویس مقاله معتبر نیست.')
        return result

    def generate(self, messages):
        response = self.client.post(
            f'{GAPGPT_BASE_URL}/chat/completions',
            headers={'Authorization': f'Bearer {GAPGPT_API_KEY}'},
            json={'model': GAPGPT_MODEL, 'messages': messages, 'temperature': 0.4, 'response_format': {'type': 'json_object'}},
        )
        if response.status_code in (401, 402, 403):
            detail = response.text[:400]
            if response.status_code in (402, 403) and not any(hint in detail.lower() for hint in QUOTA_HINTS):
                # ۴۰۳ می‌تواند دلیل دیگری هم داشته باشد؛ فقط وقتی اعتبار را
                # مطمئن می‌دانیم پردازش را متوقف می‌کنیم.
                response.raise_for_status()
            raise AiQuotaError(f'سرویس هوش مصنوعی درخواست را رد کرد ({response.status_code}): {detail}')
        response.raise_for_status()
        try:
            return json.loads(response.json()['choices'][0]['message']['content'])
        except (KeyError, IndexError, TypeError, json.JSONDecodeError) as error:
            raise ValueError('پاسخ مدل JSON معتبر نیست.') from error

    def validate_generated(self, item, section):
        for key, limit in [('title', 200), ('excerpt', 300), ('body', 20000), ('slug', 100), ('meta_title', 40), ('image_alt', 160)]:
            value = item.get(key)
            if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
                raise ValueError(f'خروجی {key} معتبر نیست.')
            item[key] = value.strip()
        meta_description = item.get('meta_description')
        if not isinstance(meta_description, str) or not 80 <= len(meta_description.strip()) <= 200:
            raise ValueError('خروجی meta_description معتبر نیست.')
        item['meta_description'] = meta_description.strip()
        faq = item.get('faq')
        # در حالت بدون هوش مصنوعی پرسش‌وپاسخ فقط از خود منبع برداشته می‌شود؛
        # ممکن است صفر تا چند پرسش باشد (سقف در rewrite.BLOG_FAQ_MAX_ITEMS).
        allowed_faq_lengths = (3,) if USE_AI else tuple(range(0, rewrite.BLOG_FAQ_MAX_ITEMS + 1))
        if not isinstance(faq, list) or len(faq) not in allowed_faq_lengths or any(not isinstance(entry, dict) or not isinstance(entry.get('q'), str) or not isinstance(entry.get('a'), str) or not entry['q'].strip() or not entry['a'].strip() for entry in faq):
            raise ValueError('خروجی faq معتبر نیست.')
        item['faq'] = [{'q': entry['q'].strip()[:240], 'a': entry['a'].strip()[:500]} for entry in faq]
        if section == 'blog' and item.get('category') not in CATEGORIES:
            raise ValueError('دسته‌بندی مقاله معتبر نیست.')

    def download_image(self, source, url, digest):
        response = self.client.get(url)
        response.raise_for_status()
        if not source.permits(str(response.url)) or not response.headers.get('content-type', '').startswith('image/'):
            return None
        image = Image.open(BytesIO(response.content)).convert('RGB')
        image.thumbnail((1800, 1800))
        name = f'automation-{digest[:20]}.webp'
        path = Path(UPLOADS_DIR) / name
        path.parent.mkdir(parents=True, exist_ok=True)
        image.save(path, 'WEBP', quality=85, method=6)
        return f'/media/{name}'

    def record_failure(self, source_name, section, url, error):
        # اگر خطای قبلی داخل تراکنش دیتابیس بوده، تراکنش باطل شده است؛
        # بدون rollback هیچ دستوری روی همین اتصال اجرا نمی‌شود.
        try:
            self.db.rollback()
        except Exception:
            pass
        digests = url_digests(url)
        placeholders = ', '.join(['%s'] * len(digests))
        with self.db.cursor() as cursor:
            cursor.execute(f'UPDATE "ContentAutomationItem" SET "status" = %s, "error" = %s, "updatedAt" = NOW() WHERE "sourceHash" IN ({placeholders})', ('failed', error[:1000], *digests))
            if cursor.rowcount == 0:
                cursor.execute('INSERT INTO "ContentAutomationItem" ("id", "sourceHash", "sourceName", "sourceUrl", "section", "status", "error", "createdAt", "updatedAt") VALUES (%s, %s, %s, %s, %s, %s, %s, NOW(), NOW())', (self.cuid(), digests[0], source_name, url, section, 'failed', error[:1000]))
        self.db.commit()

    @staticmethod
    def cuid():
        return f'c{uuid.uuid4().hex}'
