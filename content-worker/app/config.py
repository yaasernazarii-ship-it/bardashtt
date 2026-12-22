import json
import os
from dataclasses import dataclass
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Source:
    name: str
    url: str
    allowed_hosts: tuple[str, ...]

    def permits(self, url: str) -> bool:
        host = (urlparse(url).hostname or '').lower()
        return bool(host) and any(host == allowed or host.endswith(f'.{allowed}') for allowed in self.allowed_hosts)


def sources(name: str) -> tuple[Source, ...]:
    raw = os.getenv(name, '[]')
    try:
        entries = json.loads(raw)
    except json.JSONDecodeError as error:
        raise RuntimeError(f'{name} باید JSON معتبر باشد.') from error
    result = []
    for item in entries:
        source = Source(item['name'], item['url'], tuple(host.lower() for host in item['allowed_hosts']))
        if not source.url.startswith(('https://', 'http://')) or not source.allowed_hosts:
            raise RuntimeError(f'تنظیم منبع {source.name} معتبر نیست.')
        result.append(source)
    return tuple(result)


PRISMA_DATABASE_PARAMS = {'schema', 'connection_limit', 'pool_timeout'}


def postgres_connection_url(url: str) -> str:
    parsed = urlparse(url)
    query = [
        (key, value)
        for key, value in parse_qsl(parsed.query, keep_blank_values=True)
        if key not in PRISMA_DATABASE_PARAMS
    ]
    return urlunparse(parsed._replace(query=urlencode(query)))


DATABASE_URL = postgres_connection_url(os.environ['DATABASE_URL'])
# حالت تولید محتوا: local یعنی بدون هیچ اتصالی به سرویس هوش مصنوعی و ساخت مطلب
# از خودِ متن منبع با ذکر منبع؛ ai یعنی بازنویسی با مدل زبانی.
CONTENT_AI_MODE = (os.getenv('CONTENT_AI_MODE') or 'local').strip().lower()
USE_AI = CONTENT_AI_MODE in {'ai', 'on', 'true', '1'}
GAPGPT_BASE_URL = (os.getenv('GAPGPT_BASE_URL') or os.getenv('AI_BASE_URL') or 'https://api.gapgpt.app/v1').rstrip('/')
GAPGPT_API_KEY = os.getenv('GAPGPT_API_KEY') or os.getenv('AI_API_KEY', '')
if USE_AI and not GAPGPT_API_KEY:
    raise RuntimeError('در حالت ai کلید GAPGPT_API_KEY یا AI_API_KEY لازم است.')
GAPGPT_MODEL = os.getenv('GAPGPT_MODEL') or os.getenv('AI_CHAT_MODEL') or 'gpt-4o-mini'
ARTICLE_API_URL = os.getenv('ARTICLE_API_URL', 'http://127.0.0.1:8031/api/v1/generate-article').rstrip('/')
VERIFIED_BRAND_NOTES = os.getenv('VERIFIED_BRAND_NOTES', '')
AUTO_PUBLISH = os.getenv('AUTO_PUBLISH', 'false').lower() == 'true'
NEWS_INTERVAL_HOURS = int(os.getenv('NEWS_INTERVAL_HOURS', '2'))
BLOG_INTERVAL_HOURS = int(os.getenv('BLOG_INTERVAL_HOURS', '12'))
PUBLISH_SPACING_MINUTES = int(os.getenv('PUBLISH_SPACING_MINUTES', '60'))
# سقف مدت صف انتشار زمان‌بندی‌شده (ساعت). صفر یعنی بدون سقف.
PUBLISH_BACKLOG_HOURS = float(os.getenv('PUBLISH_BACKLOG_HOURS', '24'))
# چند جای خالی صف انتشار برای خط مجله کنار گذاشته شود تا خبر همیشه کل صف را پر
# نکند و مقالهٔ مجله هم (که فاصلهٔ اجرایش بیشتر است) شانس انتشار داشته باشد.
BLOG_QUEUE_RESERVE_SLOTS = int(os.getenv('BLOG_QUEUE_RESERVE_SLOTS', '2'))
# سقف مقالهٔ مجله در هر اجرا؛ مقاله‌های مجله بلند و زمان‌برند و فاصلهٔ اجرای
# خط مجله (BLOG_INTERVAL_HOURS) بیشتر است، پس هر بار فقط چند مقاله اضافه می‌شود.
BLOG_MAX_ITEMS_PER_RUN = max(1, int(os.getenv('BLOG_MAX_ITEMS_PER_RUN', '1')))
NEWS_SOURCES = sources('NEWS_FEEDS_JSON')
BLOG_SOURCES = sources('BLOG_FEEDS_JSON')
UPLOADS_DIR = os.getenv('UPLOADS_DIR', '/app/site-uploads')
