import logging
import os
import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import httpx
from apscheduler.schedulers.blocking import BlockingScheduler

from .config import BLOG_EVERGREEN_ENABLED, BLOG_INTERVAL_HOURS, BLOG_MAX_ITEMS_PER_RUN, BLOG_QUEUE_RESERVE_SLOTS, BLOG_SOURCES, NEWS_INTERVAL_HOURS, NEWS_SOURCES, USE_AI
from .worker import AiQuotaError, ContentWorker, PublishBacklogFull

# قدیمی‌ترین مقدار ممکن برای دسته یا منبعی که هنوز چیزی منتشر نکرده است؛
# چنین موردی همیشه جلوتر از بقیه در نوبت می‌ایستد.
NEVER_PUBLISHED = datetime.min.replace(tzinfo=timezone.utc)

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')

# httpx هر درخواست را با آدرس کامل در سطح INFO چاپ می‌کند و آدرس API بله توکن
# ربات را داخل خودش دارد؛ با خاموش‌کردن این سطح، توکن در لاگ سرویس نمی‌نشیند.
logging.getLogger('httpx').setLevel(logging.WARNING)

# فاصلهٔ تکرار هشدار اتمام اعتبار. هشدار فقط وقتی تکرار می‌شود که مشکل ادامه
# داشته باشد؛ وگرنه مدیر هر دو ساعت یک پیام تکراری می‌گیرد. زمان آخرین هشدار
# روی دیسک نگه داشته می‌شود تا ری‌استارت سرویس آن را از نو صفر نکند.
ALERT_REPEAT_SEC = 6 * 60 * 60
ALERT_STATE_FILE = '/run/bardasht-content-worker.alert'


def _last_alert_at():
    try:
        return float(open(ALERT_STATE_FILE).read().strip())
    except (OSError, ValueError):
        return 0.0


def notify_admin(text):
    token = os.getenv('BALE_BOT_TOKEN')
    chat = os.getenv('BALE_CHAT_ID')
    if not token or not chat:
        return
    try:
        httpx.post(
            f'https://tapi.bale.ai/bot{token}/sendMessage',
            json={'chat_id': chat, 'text': text},
            timeout=15,
        )
    except Exception:
        logging.exception('ارسال هشدار به بله انجام نشد.')


def alert_quota(error):
    now = time.time()
    if now - _last_alert_at() < ALERT_REPEAT_SEC:
        return
    try:
        with open(ALERT_STATE_FILE, 'w') as state:
            state.write(str(now))
    except OSError:
        logging.warning('ثبت زمان هشدار ممکن نشد.')
    notify_admin(
        'تولید خودکار محتوا متوقف شد: اعتبار سرویس هوش مصنوعی کافی نیست.\n'
        'تا شارژ حساب، خبر و مقالهٔ جدیدی ساخته نمی‌شود. پس از شارژ، بدون تغییر '
        'تنظیمات، دور بعدی خودکار ادامه پیدا می‌کند.\n'
        f'جزئیات: {str(error)[:300]}'
    )


def run_pipeline(section, sources):
    if not sources:
        logging.info('%s source is not configured; skipped.', section)
        return
    # چند جای خالی صف برای مجله کنار گذاشته می‌شود تا خط خبر (که هر دو ساعت
    # اجرا می‌شود) همهٔ ظرفیت ۲۴ساعتهٔ صف را پر نکند و مقالهٔ مجله بی‌سهم نماند.
    reserve = BLOG_QUEUE_RESERVE_SLOTS if (section == 'news' and (BLOG_SOURCES or BLOG_EVERGREEN_ENABLED)) else 0

    def section_slots(worker):
        slots = worker.free_publish_slots()
        if slots is None:
            return None
        slots = max(0, slots - reserve)
        if section == 'blog':
            slots = min(slots, BLOG_MAX_ITEMS_PER_RUN)
        return slots

    worker = ContentWorker()
    try:
        slots = section_slots(worker)
        if slots is not None and slots <= 0:
            logging.info('صف انتشار (%s) تا سقف مجاز پر است؛ اجرای بعدی ادامه می‌دهد.', section)
            return
        for index, source in enumerate(sources):
            # ظرفیت خالی صف بین منابع باقی‌مانده تقسیم می‌شود تا همهٔ خبرگزاری‌ها سهم داشته باشند.
            slots = section_slots(worker)
            if slots is not None and slots <= 0:
                logging.info('صف انتشار (%s) تا سقف مجاز پر است؛ اجرای بعدی ادامه می‌دهد.', section)
                return
            share = max(1, -(-slots // (len(sources) - index))) if slots is not None else None
            try:
                worker.run_source(source, section, max_items=share)
            except PublishBacklogFull as error:
                logging.info('پردازش %s متوقف شد: %s', section, error)
                return
            except AiQuotaError as error:
                # اعتبار سرویس تمام شده؛ ادامه‌دادن فقط درخواست‌های بی‌نتیجه
                # تولید می‌کند و چیزی منتشر نمی‌شود.
                logging.error('پردازش %s متوقف شد: %s', section, error)
                alert_quota(error)
                return
            except Exception:
                logging.exception('پردازش منبع %s در جریان %s ناموفق بود.', source.name, section)
    finally:
        worker.close()


def run_blog_pipeline():
    """خط مجله: مقاله‌های آمادهٔ موضوعی و منابع فید را به نوبت و بر اساس کهنگی می‌نویسد.

    هر بار فقط یک مورد (مقالهٔ آماده یا یک منبع فید) پردازش می‌شود و موردی که
    دیرتر از همه در دسته یا منبعش مطلبی منتشر شده، اول نوبت می‌گیرد؛ این‌طور
    همهٔ موضوع‌ها و منابع به چرخش می‌رسند و یک دسته یا منبع برای مدت طولانی
    بی‌مطلب نمی‌ماند.
    """
    if not BLOG_SOURCES and not BLOG_EVERGREEN_ENABLED:
        logging.info('منبعی برای مجله تنظیم نشده و مقالهٔ آماده‌ای فعال نیست؛ خط مجله اجرا نمی‌شود.')
        return
    worker = ContentWorker()
    try:
        slots = worker.free_publish_slots()
        if slots is not None:
            slots = min(slots, BLOG_MAX_ITEMS_PER_RUN)
            if slots <= 0:
                logging.info('صف انتشار (blog) تا سقف مجاز پر است؛ اجرای بعدی ادامه می‌دهد.')
                return
            budget = slots
        else:
            budget = BLOG_MAX_ITEMS_PER_RUN

        categories, source_times = worker.blog_coverage()
        evergreens = worker.blog_evergreen_candidates()
        sources = list(BLOG_SOURCES)
        failed_evergreen = set()
        failed_sources = set()
        made = 0

        def latest_evergreen():
            best, best_time = None, None
            for index, article in enumerate(evergreens):
                if index in failed_evergreen:
                    continue
                when = categories.get(article.get('category')) or NEVER_PUBLISHED
                if best is None or when < best_time:
                    best, best_time = (index, article), when
            return best, best_time

        def latest_source():
            best, best_time = None, None
            for source in sources:
                if source.name in failed_sources:
                    continue
                when = source_times.get(source.name) or NEVER_PUBLISHED
                if best is None or when < best_time:
                    best, best_time = source, when
            return best, best_time

        while made < budget:
            evergreen, evergreen_time = latest_evergreen()
            source, source_time = latest_source()
            if evergreen is None and source is None:
                break
            if evergreen is not None and (source is None or evergreen_time <= source_time):
                index, article = evergreen
                try:
                    if worker.import_evergreen(article):
                        made += 1
                        categories[article['category']] = datetime.now(timezone.utc)
                    else:
                        failed_evergreen.add(index)
                except PublishBacklogFull as error:
                    logging.info('پردازش مجله متوقف شد: %s', error)
                    break
                except AiQuotaError as error:
                    logging.error('پردازش مجله متوقف شد: %s', error)
                    alert_quota(error)
                    break
                except Exception:
                    failed_evergreen.add(index)
                    logging.exception('انتشار مقالهٔ آمادهٔ مجله ناموفق بود: %s', article.get('slug'))
            else:
                try:
                    imported = worker.run_source(source, 'blog', max_items=budget - made)
                except PublishBacklogFull as error:
                    logging.info('پردازش مجله متوقف شد: %s', error)
                    break
                except AiQuotaError as error:
                    logging.error('پردازش مجله متوقف شد: %s', error)
                    alert_quota(error)
                    break
                except Exception:
                    failed_sources.add(source.name)
                    logging.exception('پردازش منبع مجله %s ناموفق بود.', source.name)
                    continue
                made += imported
                if imported:
                    source_times[source.name] = datetime.now(timezone.utc)
                else:
                    failed_sources.add(source.name)
    finally:
        worker.close()


def main():
    # یک کارگر برای اجرای زمان‌بند کافی است تا خط خبر و مجله هم‌زمان روی یک
    # ظرفیت خالی صف حساب نکنند و مجموع مطلب‌ها از سقف صف بیشتر نشود.
    scheduler = BlockingScheduler(timezone='Asia/Tehran', executors={'default': {'type': 'threadpool', 'max_workers': 1}})
    # خط خبر چند ثانیه طول می‌کشد و اگر خط مجله هم‌لحظه با آن بیاید، مهلت
    # پیش‌فرض APScheduler (یک ثانیه) رد می‌شود و اجرای مجله بی‌صدا می‌افتد.
    # مهلت سخاوتمندانه + شروع با فاصلهٔ چند دقیقه‌ای تضمین می‌کند هر دو خط اجرا شوند.
    scheduler.add_job(
        run_pipeline, 'interval', args=('news', NEWS_SOURCES), hours=NEWS_INTERVAL_HOURS,
        id='news', max_instances=1, coalesce=True, misfire_grace_time=15 * 60,
    )
    if BLOG_SOURCES or BLOG_EVERGREEN_ENABLED:
        scheduler.add_job(
            run_blog_pipeline, 'interval', hours=BLOG_INTERVAL_HOURS,
            id='blog', max_instances=1, coalesce=True, misfire_grace_time=6 * 60 * 60,
            next_run_time=datetime.now(ZoneInfo('Asia/Tehran')) + timedelta(minutes=5),
        )
    else:
        logging.info('منبعی برای مجله تنظیم نشده و مقالهٔ آماده‌ای فعال نیست؛ خط مجله اجرا نمی‌شود.')
    if not USE_AI:
        # در حالت محلی، خبر و مقالهٔ مجله هر دو از متن منبع فارسی بازنویسی می‌شوند.
        logging.info('حالت بدون هوش مصنوعی فعال است؛ اخبار و مقاله‌های مجله از متن منبع فارسی بازنویسی می‌شوند.')
    run_pipeline('news', NEWS_SOURCES)
    run_blog_pipeline()
    scheduler.start()


if __name__ == '__main__':
    main()
