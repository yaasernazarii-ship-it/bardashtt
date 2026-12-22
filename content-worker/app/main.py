import logging
import os
import time

import httpx
from apscheduler.schedulers.blocking import BlockingScheduler

from .config import BLOG_INTERVAL_HOURS, BLOG_MAX_ITEMS_PER_RUN, BLOG_QUEUE_RESERVE_SLOTS, BLOG_SOURCES, NEWS_INTERVAL_HOURS, NEWS_SOURCES, USE_AI
from .worker import AiQuotaError, ContentWorker, PublishBacklogFull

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
    reserve = BLOG_QUEUE_RESERVE_SLOTS if (section == 'news' and BLOG_SOURCES) else 0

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


def main():
    # یک کارگر برای اجرای زمان‌بند کافی است تا خط خبر و مجله هم‌زمان روی یک
    # ظرفیت خالی صف حساب نکنند و مجموع مطلب‌ها از سقف صف بیشتر نشود.
    scheduler = BlockingScheduler(timezone='Asia/Tehran', executors={'default': {'type': 'threadpool', 'max_workers': 1}})
    scheduler.add_job(run_pipeline, 'interval', args=('news', NEWS_SOURCES), hours=NEWS_INTERVAL_HOURS, id='news', max_instances=1, coalesce=True)
    if BLOG_SOURCES:
        scheduler.add_job(run_pipeline, 'interval', args=('blog', BLOG_SOURCES), hours=BLOG_INTERVAL_HOURS, id='blog', max_instances=1, coalesce=True)
    else:
        logging.info('منبعی برای مجله تنظیم نشده است؛ خط مجله اجرا نمی‌شود.')
    if not USE_AI:
        # در حالت محلی، خبر و مقالهٔ مجله هر دو از متن منبع فارسی بازنویسی می‌شوند.
        logging.info('حالت بدون هوش مصنوعی فعال است؛ اخبار و مقاله‌های مجله از متن منبع فارسی بازنویسی می‌شوند.')
    run_pipeline('news', NEWS_SOURCES)
    run_pipeline('blog', BLOG_SOURCES)
    scheduler.start()


if __name__ == '__main__':
    main()
