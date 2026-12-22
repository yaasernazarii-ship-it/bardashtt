"""بستهٔ مقاله‌های آمادهٔ موضوعی مجله برداشت.

این مقاله‌ها برای موضوع‌هایی نوشته شده‌اند که فید منبع فارسیِ مناسب و
قابل‌اعتمادی ندارند (مثل تست بازیگری، زبان بدن یا هوش هیجانی) و هر ۲۰ دستهٔ
مجله را پوشش می‌دهند. محتوای بیرونی ندارند و با همان مسیر اعتبارسنجی و
انتشار مقاله‌های مجله منتشر می‌شوند؛ در `body` فقط سرتیتر «## » و «### »،
سطرهای فهرست «• » و پاراگراف مجاز است.

ترتیب مقاله‌ها فقط برای امتیاز برابر در چرخش موضوع‌ها اهمیت دارد.
"""

from .acting import ARTICLES as _ACTING
from .cinema import ARTICLES as _CINEMA
from .communication import ARTICLES as _COMMUNICATION
from .culture import ARTICLES as _CULTURE
from .growth import ARTICLES as _GROWTH
from .self import ARTICLES as _SELF

EVERGREEN_ARTICLES = tuple(_ACTING + _CINEMA + _CULTURE + _GROWTH + _SELF + _COMMUNICATION)
