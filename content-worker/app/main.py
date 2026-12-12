import logging
import os
import time

import httpx
from apscheduler.schedulers.blocking import BlockingScheduler

from .config import BLOG_INTERVAL_HOURS, BLOG_SOURCES, NEWS_INTERVAL_HOURS, NEWS_SOURCES
from .worker import AiQuotaError, ContentWorker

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
    worker = ContentWorker()
    try:
        for source in sources:
            try:
                worker.run_source(source, section)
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
    scheduler = BlockingScheduler(timezone='Asia/Tehran')
    scheduler.add_job(run_pipeline, 'interval', args=('news', NEWS_SOURCES), hours=NEWS_INTERVAL_HOURS, id='news', max_instances=1, coalesce=True)
    scheduler.add_job(run_pipeline, 'interval', args=('blog', BLOG_SOURCES), hours=BLOG_INTERVAL_HOURS, id='blog', max_instances=1, coalesce=True)
    run_pipeline('news', NEWS_SOURCES)
    run_pipeline('blog', BLOG_SOURCES)
    scheduler.start()


if __name__ == '__main__':
    main()
