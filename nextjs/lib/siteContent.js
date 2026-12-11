import { cache } from 'react';
import { prisma } from '@/lib/prisma';
import { SEO_GROUPS } from '@/lib/seoFields';
import { FORM_GROUPS } from '@/lib/formFields';
import { withTimeout } from '@/lib/withTimeout';

// رجیستری متن‌های قابل‌ویرایش صفحات.
// هر فیلد: key یکتا، label فارسی، type ('text' | 'textarea' | 'image' | 'images' | 'list')، و مقدار پیش‌فرض.
//  - image: مقدار یک نشانی تصویر است؛ در پنل با دکمهٔ آپلود قابل‌تغییر است.
//  - images: چند عکس (اسلایدشو/گالری)؛ هر عکس در یک خط ذخیره می‌شود. در پنل می‌توان عکس افزود/حذف/جابه‌جا کرد و در صفحه با splitLines() به آرایه تبدیل می‌شود.
//  - list: چند مورد، هر مورد در یک خط؛ در صفحه با splitLines() به آرایه تبدیل می‌شود.
// برای افزودن متن جدید کافی است فیلد را اینجا اضافه و در صفحه با t('key') بخوانید.
export const CONTENT_GROUPS = [
  {
    id: 'siteBrand',
    title: 'برند و لوگوی سایت (نوار بالای همهٔ صفحات)',
    fields: [
      { key: 'site.logo', label: 'لوگوی نوار بالای سایت (کنار «خانه»)', type: 'image', default: '/imgg.png' },
    ],
  },
  {
    id: 'home',
    title: 'صفحهٔ اصلی',
    fields: [
      { key: 'home.hero.featuredImage', label: 'تصویر اول هدر صفحهٔ اصلی (پیش از اسلایدها؛ خالی = نمایش داده نشود)', type: 'image', default: '/home-acting-workshop.jpg' },
      { key: 'home.story.image', label: 'داستان ما — تصویر تمرین بازیگری', type: 'image', default: '/home-acting-workshop.jpg' },
      { key: 'home.story.imageAlt', label: 'داستان ما — توضیح تصویر', type: 'text', default: 'تمرین گروهی بازیگری در خانه برداشت' },
      { key: 'home.hero.bgImage', label: 'عکس پس‌زمینهٔ هدر صفحهٔ اصلی', type: 'image', default: '/hero-cinema-bg.webp' },
      { key: 'home.hero.slides', label: 'اسلایدهای هدر صفحهٔ اصلی (چند عکس — افزودن/حذف/جابه‌جایی؛ اگر خالی باشد همان عکس پس‌زمینهٔ بالا نشان داده می‌شود)', type: 'images', default: '' },
      { key: 'home.hero.eyebrow', label: 'برچسب بالای عنوان', type: 'text', default: 'اولین آموزشگاه رایگان بازیگری سینما در ایران' },
      { key: 'home.hero.title', label: 'عنوان اصلی (شعار)', type: 'text', default: 'شاید این بار قصه زندگی تو باشد' },
      { key: 'home.hero.ctaPrimary', label: 'دکمهٔ اصلی', type: 'text', default: 'مشاهده دوره‌ها' },
      { key: 'home.hero.ctaSecondary', label: 'دکمهٔ دوم', type: 'text', default: 'درباره ما' },
      { key: 'home.seo.heading', label: 'بخش معرفی خانه — عنوان', type: 'text', default: 'آموزش رایگان بازیگری سینما در تهران' },
      { key: 'home.seo.text', label: 'بخش معرفی خانه — متن', type: 'textarea', default: 'خانواده برداشت، آموزشگاه رایگان بازیگری سینما در تهران است که از سال ۱۳۹۷ فعالیت می‌کند. دوره‌های جامع حضوری و غیرحضوری بازیگری برای نوجوانان، جوانان و بزرگسالان را به‌صورت ۱۰۰ درصد رایگان برگزار می‌کند.' },
      { key: 'home.faq.heading', label: 'پرسش‌های هویتی خانه — عنوان', type: 'text', default: 'پرسش‌های متداول خانه برداشت' },
      { key: 'home.faq.items', label: 'پرسش‌های هویتی خانه — موارد (هر خط: سؤال | پاسخ)', type: 'list', default: 'خانواده برداشت، خانه برداشت و تک برداشت چه ارتباطی با هم دارند؟ | خانواده برداشت نام جامعه مخاطبان مجموعه است؛ خانه برداشت مرکز آموزشی و تولیدی مجموعه و آموزشگاه آزاد سینمایی تک برداشت نام رسمی آموزشی دارای مجوز آن است.\nچرا آموزش اولیه بازیگری در خانه برداشت رایگان است؟ | آموزش اولیه رایگان است تا علاقه‌مندان بتوانند بدون مانع مالی، استعداد و مسیر آموزشی خود را در بازیگری سینما آغاز کنند.\nدوره‌ها و شعب خانه برداشت در کدام شهرها فعال است؟ | خانه برداشت در تهران و ساری فعالیت آموزشی دارد و اطلاعات دوره‌ها و زمان ثبت‌نام از طریق وب‌سایت منتشر می‌شود.\nمتد آموزشی آموزشگاه چیست و توسط چه کسی هدایت می‌شود؟ | مسیر آموزشی بر متد پنج سؤال طلایی استوار است؛ این متد توسط یاسر نظری طراحی و هدایت می‌شود.' },

      // بخش داستان ما
      { key: 'about.story.eyebrow', label: 'داستان — برچسب', type: 'text', default: 'داستان ما' },
      { key: 'about.story.heading', label: 'داستان — عنوان', type: 'text', default: 'از ۱۳۹۷ تا امروز' },
      { key: 'about.story.intro', label: 'داستان — جملهٔ آغازین', type: 'text', default: 'خانواده برداشت با یک باور ساده اما انقلابی شکل گرفت:' },
      { key: 'about.story.lead', label: 'داستان — جملهٔ شاخص', type: 'text', default: 'استعداد نباید گرو پول باشد.' },
      { key: 'about.story.p1', label: 'داستان — پاراگراف ۱', type: 'textarea', default: 'از همان روز اول تصمیم گرفتیم درهایمان را برای همه باز بگذاریم. امروز به عنوان تنها آموزشگاه رایگان بازیگری سینما در کشور شناخته می‌شویم؛ با مجوز رسمی، دوره‌های تخصصی و کمپ‌های آموزشی که برای هنرجویان در تمامی سنین طراحی شده‌اند.' },
      { key: 'about.story.p2', label: 'داستان — پاراگراف ۲', type: 'textarea', default: 'هنرجویان علاوه بر حضور در کلاس‌ها، در آفیش‌ها و اردوهای آموزشی ۲۴ ساعته تا ۱۰ روزه شرکت می‌کنند و از نزدیک با فضای واقعی تولید آثار سینمایی آشنا می‌شوند.' },
      { key: 'about.story.p3', label: 'داستان — پاراگراف ۳', type: 'textarea', default: 'ما باور داریم هر استعدادی شایسته دیده شدن است و هر رویا می‌تواند با آموزش درست به واقعیت تبدیل شود.' },

      // بخش آمار (چارت سال تاسیس / شعبه‌ها / رایگان / مسیر آموزشی)
      { key: 'about.stat1.num', label: 'آمار ۱ — عدد', type: 'text', default: '۱۳۹۷' },
      { key: 'about.stat1.label', label: 'آمار ۱ — برچسب', type: 'text', default: 'سال تأسیس' },
      { key: 'about.stat2.num', label: 'آمار ۲ — عدد', type: 'text', default: '۲' },
      { key: 'about.stat2.label', label: 'آمار ۲ — برچسب', type: 'text', default: 'شعبه فعال' },
      { key: 'about.stat3.num', label: 'آمار ۳ — عدد', type: 'text', default: '۱۰۰٪' },
      { key: 'about.stat3.label', label: 'آمار ۳ — برچسب', type: 'text', default: 'رایگان' },
      { key: 'about.stat4.num', label: 'آمار ۴ — عدد', type: 'text', default: '۵' },
      { key: 'about.stat4.label', label: 'آمار ۴ — برچسب', type: 'text', default: 'مسیر آموزشی' },
    ],
  },
  {
    id: 'about',
    title: 'دربارهٔ ما',
    fields: [
      { key: 'about.intro.heading', label: 'معرفی — عنوان', type: 'text', default: 'جایی که رویاهای سینمایی به واقعیت می‌پیوندند' },
      { key: 'about.story.image', label: 'معرفی — عکس کنار متن (خالی = بدون عکس)', type: 'image', default: '/story-venue.jpg' },
      { key: 'about.intro.lead', label: 'معرفی — متن', type: 'textarea', default: '«خانواده برداشت» فراتر از یک فضای آموزشی، یک جامعه‌ی بزرگ هنری است؛ جایی که بیش از ۲۰۰ هزار هنرجو و علاقه‌مند به سینما گرد هم آمده‌اند تا مسیر حرفه‌ای شدن را با اصالت، صداقت و آموزش‌های استاندارد طی کنند.' },
      { key: 'about.founder.name', label: 'بنیان‌گذار — نام', type: 'text', default: 'یاسر نظری' },
      { key: 'about.founder.title', label: 'بنیان‌گذار — عنوان شغلی', type: 'text', default: 'کارگردان سینما · نویسنده کتاب «پنج متد طلایی»' },
      { key: 'about.founder.bio1', label: 'بنیان‌گذار — بیو ۱', type: 'textarea', default: 'یاسر نظری، کارگردان سینما و نویسنده کتاب «پنج متد طلایی»، فعالیت هنری خود را با رویکردی عمیق، فلسفی و نمادین پیگیری می‌کند. او معتقد است سینما فراتر از یک سرگرمی، ابزاری برای واکاوی پیچیدگی‌های رفتار انسانی است.' },
      { key: 'about.founder.bio2', label: 'بنیان‌گذار — بیو ۲', type: 'textarea', default: 'تخصص و دانش او حاصل سال‌ها تجربه عملی در بیش از ۸۰ پروژه سینمایی، تلویزیونی و تبلیغاتی در مقام کارگردان، تهیه‌کننده و مدیر تولید است. او با تکیه بر تحصیلات آکادمیک خود — شامل مدرک درجه یک هنری (معادل دکتری فیلم‌سازی) از کالج ابن‌سینا گرجستان و کارشناسی ارشد فیلم‌سازی از دانشگاه آکسفورد انگلستان — و همچنین کسب افتخارات بین‌المللی نظیر جایزه بهترین کارگردانی از جشنواره زاگرب کرواسی، نگاهی استاندارد و جهانی به هنر سینما دارد.' },
      { key: 'about.founder.bio3', label: 'بنیان‌گذار — بیو ۳', type: 'textarea', default: 'وی علاوه بر فعالیت‌های هنری، با دریافت مجوزهای رسمی از وزارت فرهنگ و ارشاد اسلامی و سازمان فنی و حرفه‌ای کشور، بنیان‌گذار «آموزشگاه خانواده برداشت» است؛ مجموعه‌ای که امروز با همراهی بیش از ۲۰۰ هزار هنرجو و علاقه‌مند، به یکی از پرمخاطب‌ترین قطب‌های آموزشی بازیگری در کشور تبدیل شده است. او با تلفیق هنر، تحلیل رفتار و مهارت‌های کسب‌وکار، بستری فراهم کرده تا هنرجویان نه‌تنها تکنیک بازیگری، بلکه مهارت‌های زیستن و حضور در فضای حرفه‌ای سینما را بیاموزند.' },

      // بخش معرفی و کارت‌ها
      { key: 'about.intro.eyebrow', label: 'معرفی — برچسب', type: 'text', default: 'آموزشگاه خانواده برداشت' },
      { key: 'about.card1.title', label: 'کارت ۱ — عنوان', type: 'text', default: 'چرا خانواده برداشت؟' },
      { key: 'about.card1.body', label: 'کارت ۱ — متن', type: 'textarea', default: 'ما معتقدیم سینما یعنی «زندگی». اینجا آموزش بازیگری و فیلم‌سازی صرفاً محدود به تئوری‌های کتابی نیست؛ بلکه متمرکز بر «متد پنج سؤال طلایی» و انتقال تجربه‌ی عملی است که یاسر نظری در بیش از ۸۰ پروژه‌ی سینمایی کسب کرده است. هدف ما این است که هنرجو در پایان دوره تنها یک بازیگر نباشد، بلکه یک آرتیستِ صاحب‌سبک و تحلیلگر رفتار باشد.' },
      { key: 'about.card2.title', label: 'کارت ۲ — عنوان', type: 'text', default: 'اعتبار و مجوزها' },
      { key: 'about.card2.body', label: 'کارت ۲ — متن', type: 'textarea', default: 'تعهد ما به آموزش اصولی با پشتوانه‌ی قانونیِ کامل همراه است. آموزشگاه ما تحت عنوان «آموزشگاه آزاد سینمایی تک‌برداشت» دارای مجوزهای رسمی زیر است:' },
      { key: 'about.card2.items', label: 'کارت ۲ — فهرست مجوزها (هر مورد یک خط)', type: 'list', default: 'پروانه تأسیس آموزشگاه آزاد سینمایی — سازمان آموزش فنی و حرفه‌ای کشور\nپروانه‌های فعالیت در حوزه‌ی کارگردانی، فیلم‌نامه‌نویسی و مشاوره‌ی کسب‌وکار فرهنگی — وزارت فرهنگ و ارشاد اسلامی' },
      { key: 'about.intro.closing', label: 'معرفی — جمع‌بندی', type: 'textarea', default: 'این مجوزها گواه آن است که شما در فضایی کاملاً استاندارد، قانونی و معتبر آموزش می‌بینید. ما در «خانواده برداشت» پلی هستیم میان استعدادهای نهفته‌ی شما و سینمای حرفه‌ای ایران؛ جایی که قرار است با هم، آینده‌ای روشن برای سینمای این سرزمین بسازیم.' },

      // بنیان‌گذار (بخش دوم)
      { key: 'about.founder.eyebrow', label: 'بنیان‌گذار — برچسب', type: 'text', default: 'بنیان‌گذار' },
      { key: 'about.founder.heading', label: 'بنیان‌گذار — عنوان بخش', type: 'text', default: 'یاسر نظری' },
      { key: 'about.founder.subtitle', label: 'بنیان‌گذار — زیرعنوان بخش', type: 'text', default: 'سینماگر، نویسنده و تحلیلگر رفتار' },
      { key: 'about.founder.tags', label: 'بنیان‌گذار — برچسب‌ها (هر مورد یک خط)', type: 'list', default: 'کارگردان سینما\nتهیه‌کننده\nدکتری فیلم‌سازی\nارشد آکسفورد\nبرنده جایزه زاگرب' },
      { key: 'about.founder.link', label: 'بنیان‌گذار — متن دکمهٔ معرفی و سوابق', type: 'text', default: 'معرفی و سوابق یاسر نظری' },

      // رزومه
      { key: 'about.resume.eyebrow', label: 'رزومه — برچسب', type: 'text', default: 'رزومه حرفه‌ای' },
      { key: 'about.resume.heading', label: 'رزومه — عنوان', type: 'text', default: 'سوابق و افتخارات یاسر نظری' },
      { key: 'about.edu.heading', label: 'رزومه — عنوان تحصیلات', type: 'text', default: 'تحصیلات' },
      { key: 'about.edu.items', label: 'رزومه — فهرست تحصیلات (هر مورد یک خط)', type: 'list', default: 'مدرک درجه یک هنری (معادل دکتری فیلم‌سازی) — کالج ابن‌سینا، گرجستان\nکارشناسی ارشد فیلم‌سازی — دانشگاه آکسفورد، انگلستان' },
      { key: 'about.edu1.cap', label: 'رزومه — عنوان گواهی ۱', type: 'text', default: 'کالج ابن‌سینا · گرجستان' },
      { key: 'about.edu2.cap', label: 'رزومه — عنوان گواهی ۲', type: 'text', default: 'آکسفورد · انگلستان' },
      { key: 'about.honors.heading', label: 'رزومه — عنوان افتخارات', type: 'text', default: 'افتخارات' },
      { key: 'about.honors.items', label: 'رزومه — فهرست افتخارات (هر مورد یک خط)', type: 'list', default: 'برنده جایزه بهترین کارگردان — جشنواره زاگرب، کرواسی' },
      { key: 'about.honors.image', label: 'رزومه — عکس کنار افتخارات (خالی = نماد جام)', type: 'image', default: '' },
      { key: 'about.licenses.heading', label: 'رزومه — عنوان مجوزها', type: 'text', default: 'مجوزهای رسمی' },
      { key: 'about.licenses.items', label: 'رزومه — فهرست مجوزها (هر مورد یک خط)', type: 'list', default: 'پروانه فعالیت کارگردانی و فیلم‌نامه‌نویسی — وزارت فرهنگ و ارشاد اسلامی\nپروانه فعالیت مشاوره فرهنگی و هنری کسب‌وکار — وزارت فرهنگ و ارشاد اسلامی\nپروانه تأسیس آموزشگاه آزاد سینمایی «تک برداشت» — سازمان فنی و حرفه‌ای کشور' },
      { key: 'about.licenses.image', label: 'رزومه — عکس کنار مجوزها (خالی = نماد طومار)', type: 'image', default: '' },
      { key: 'about.skills.heading', label: 'رزومه — عنوان مهارت‌ها', type: 'text', default: 'حوزه تخصصی و مهارت‌ها' },
      { key: 'about.skills.g1.label', label: 'مهارت‌ها — عنوان گروه ۱', type: 'text', default: 'هنری' },
      { key: 'about.skills.g1.items', label: 'مهارت‌ها — گروه ۱ (هر مورد یک خط)', type: 'list', default: 'کارگردانی سینما\nفیلم‌نامه‌نویسی\nمربیگری بازیگری' },
      { key: 'about.skills.g2.label', label: 'مهارت‌ها — عنوان گروه ۲', type: 'text', default: 'تحلیلی و مدیریتی' },
      { key: 'about.skills.g2.items', label: 'مهارت‌ها — گروه ۲ (هر مورد یک خط)', type: 'list', default: 'تحلیل رفتار\nفن بیان و سخنوری\nمشاوره کسب‌وکار فرهنگی\nمدیریت تولید و برنامه‌ریزی' },

      // مسیر رشد هنرجو
      { key: 'about.path.eyebrow', label: 'مسیر رشد — برچسب', type: 'text', default: 'مسیر رشد هنرجو' },
      { key: 'about.path.heading', label: 'مسیر رشد — عنوان', type: 'text', default: 'از علاقه تا تجربهٔ واقعی بازیگری' },
      { key: 'about.path.text', label: 'مسیر رشد — توضیح', type: 'textarea', default: 'آموزش در خانواده برداشت فقط به حضور در کلاس محدود نیست؛ هنرجو در یک مسیر مرحله‌به‌مرحله با تمرین، بازخورد، کار گروهی و تجربهٔ جلوی دوربین رشد می‌کند.' },
      { key: 'about.path.items', label: 'مسیر رشد — مراحل (هر خط: عنوان | توضیح؛ شماره خودکار)', type: 'list', default: 'آموزش پایه | شناخت بدن، بیان، تمرکز و اصول حضور در صحنه و مقابل دوربین.\nتمرین و بازخورد | تمرین‌های منظم فردی و گروهی برای تبدیل آموخته‌ها به مهارت عملی.\nتجربهٔ تولید | آشنایی با فضای واقعی فیلم‌سازی و همکاری در یک گروه خلاق.\nمسیر پیشرفت | ادامهٔ آموزش از سطح مقدماتی تا تکمیلی و پیشرفته بر اساس آمادگی هنرجو.\nارزیابی و گواهینامه | بررسی شرایط آموزشی و آزمون پایانی برای هنرجویانی که مسیر را کامل می‌کنند.\nساخت رزومه | ثبت تجربه‌ها و معرفی توانایی‌های هنرجو برای ادامهٔ مسیر حرفه‌ای.' },
      { key: 'about.path.cta', label: 'مسیر رشد — متن دکمه', type: 'text', default: 'مشاهدهٔ دوره‌ها' },

      // چرا ما؟
      { key: 'about.creds.image', label: 'چرا ما؟ — عکس پس‌زمینهٔ نوار تیره (خالی = اولین اسلاید هدر)', type: 'image', default: '' },
      { key: 'about.creds.eyebrow', label: 'چرا ما؟ — برچسب', type: 'text', default: 'چرا ما؟' },
      { key: 'about.creds.heading', label: 'چرا ما؟ — عنوان', type: 'text', default: 'دلایل انتخاب خانواده برداشت' },
      { key: 'about.cred1.title', label: 'چرا ما؟ — کارت ۱ عنوان', type: 'text', default: 'جایزه بین‌المللی زاگرب' },
      { key: 'about.cred1.body', label: 'چرا ما؟ — کارت ۱ متن', type: 'textarea', default: 'برنده جایزه بهترین کارگردانی از جشنواره معتبر بین‌المللی زاگرب کرواسی' },
      { key: 'about.cred2.title', label: 'چرا ما؟ — کارت ۲ عنوان', type: 'text', default: 'مجوز رسمی آموزشی' },
      { key: 'about.cred2.body', label: 'چرا ما؟ — کارت ۲ متن', type: 'textarea', default: 'دارای مجوز رسمی از ادارات آموزشی ذی‌صلاح — آموزشی معتبر و قانونی' },
      { key: 'about.cred3.title', label: 'چرا ما؟ — کارت ۳ عنوان', type: 'text', default: '۱۰۰٪ رایگان' },
      { key: 'about.cred3.body', label: 'چرا ما؟ — کارت ۳ متن', type: 'textarea', default: 'اولین و تنها آموزشگاه بازیگری کاملاً رایگان در ایران — بدون هیچ هزینه‌ای' },

      // ارزش‌ها
      { key: 'about.values.eyebrow', label: 'ارزش‌ها — برچسب', type: 'text', default: 'ارزش‌های ما' },
      { key: 'about.values.heading', label: 'ارزش‌ها — عنوان', type: 'text', default: 'چه چیزی ما را متفاوت می‌کند' },
      { key: 'about.value1.title', label: 'ارزش ۱ — عنوان', type: 'text', default: 'دسترسی آزاد' },
      { key: 'about.value1.body', label: 'ارزش ۱ — متن', type: 'textarea', default: 'هنر و آموزش بازیگری برای همه. هیچ مانع مالی در مسیر استعداد وجود ندارد.' },
      { key: 'about.value2.title', label: 'ارزش ۲ — عنوان', type: 'text', default: 'آموزش حرفه‌ای' },
      { key: 'about.value2.body', label: 'ارزش ۲ — متن', type: 'textarea', default: 'تکنیک‌های اثبات‌شده بازیگری با اساتید باتجربه و دانش‌آموخته خارج از کشور.' },
      { key: 'about.value3.title', label: 'ارزش ۳ — عنوان', type: 'text', default: 'تجربه واقعی' },
      { key: 'about.value3.body', label: 'ارزش ۳ — متن', type: 'textarea', default: 'اردوها، آفیش‌ها و حضور در پروژه‌های واقعی سینمایی در کنار آموزش نظری.' },

      // تماس (پایین صفحه)
      { key: 'about.contact.eyebrow', label: 'تماس — برچسب', type: 'text', default: 'تماس با ما' },
      { key: 'about.contact.heading', label: 'تماس — عنوان', type: 'text', default: 'در تماسیم' },
      { key: 'about.contact.logo', label: 'تماس — لوگوی وسط نوار', type: 'image', default: '/bardasht-logo.png' },
      { key: 'about.contact.phoneLabel', label: 'تماس — برچسب تلفن', type: 'text', default: 'تلفن' },
    ],
  },
  {
    id: 'courses',
    title: 'صفحهٔ دورهٔ جامع حضوری',
    fields: [
      { key: 'courses.title', label: 'عنوان', type: 'text', default: 'مسیر آموزشی خانواده برداشت' },
      { key: 'courses.subtitle', label: 'زیرعنوان', type: 'text', default: '۵ مرحله برای تبدیل علاقه به مهارت حرفه‌ای' },
      { key: 'courses.slides', label: 'اسلایدشوی بالای صفحه (افزودن/حذف/جابه‌جایی عکس؛ خالی = بدون اسلایدشو)', type: 'images', default: '' },
      { key: 'courses.intro.heading', label: 'بخش معرفی دوره‌ها — عنوان', type: 'text', default: 'دوره‌های رایگان بازیگری برای همهٔ سنین' },
      { key: 'courses.intro.text', label: 'بخش معرفی دوره‌ها — متن', type: 'textarea', default: 'دوره‌های خانواده برداشت برای نوجوانان، جوانان و بزرگسالان طراحی شده‌اند و مسیر آموزش بازیگری را از مقدماتی تا پیشرفته پوشش می‌دهند.' },
      { key: 'courses.intro.register', label: 'بخش معرفی دوره‌ها — دکمهٔ ثبت‌نام', type: 'text', default: 'ثبت‌نام رایگان' },
      { key: 'courses.intro.path', label: 'بخش معرفی دوره‌ها — دکمهٔ مسیر رشد', type: 'text', default: 'آشنایی با مسیر رشد هنرجو' },
      { key: 'courses.intro.form', label: 'بخش معرفی دوره‌ها — دکمهٔ فرم ثبت‌نام', type: 'text', default: 'ثبت‌نام با فرم' },
      { key: 'courses.intro.formHref', label: 'بخش معرفی دوره‌ها — نشانی فرم ثبت‌نام (خالی = پنهان)', type: 'text', default: '/f/course-registration' },
      { key: 'courses.faq.heading', label: 'بخش پرسش‌های دوره‌ها — عنوان', type: 'text', default: 'سؤالات متداول دربارهٔ دوره‌ها' },
      { key: 'courses.faq.all', label: 'بخش پرسش‌های دوره‌ها — لینک همهٔ سؤال‌ها', type: 'text', default: 'مشاهدهٔ همهٔ سؤالات متداول' },
    ],
  },
  {
    id: 'gallery',
    title: 'صفحهٔ گالری',
    fields: [
      { key: 'gallery.tag', label: 'برچسب', type: 'text', default: 'تصاویر' },
      { key: 'gallery.title', label: 'عنوان', type: 'text', default: 'گالری' },
      { key: 'gallery.subtitle', label: 'زیرعنوان', type: 'text', default: 'لحظه‌هایی از کلاس‌ها، اردوها و فعالیت‌های ما' },
      { key: 'gallery.slides', label: 'اسلایدشوی بالای صفحه (افزودن/حذف/جابه‌جایی عکس؛ خالی = بدون اسلایدشو)', type: 'images', default: '' },
    ],
  },
  {
    id: 'faq',
    title: 'سؤالات متداول',
    fields: [
      { key: 'faq.tag', label: 'برچسب بالای عنوان', type: 'text', default: 'راهنمای هنرجویان' },
      { key: 'faq.title', label: 'عنوان', type: 'text', default: 'سؤالات متداول' },
      { key: 'faq.subtitle', label: 'زیرعنوان', type: 'text', default: 'پاسخ سؤال‌های رایج درباره ثبت‌نام، دوره‌ها، گواهینامه و روند آموزشی خانواده برداشت.' },
      { key: 'faq.side.tag', label: 'برچسب کادر پشتیبانی', type: 'text', default: 'پشتیبانی مستقیم' },
      { key: 'faq.side.heading', label: 'عنوان کادر پشتیبانی', type: 'text', default: 'اگر پاسخ را پیدا نکردید' },
      { key: 'faq.side.text', label: 'متن کادر پشتیبانی', type: 'textarea', default: 'اگر سؤال شما در این بخش نیست، تیم پشتیبانی خانواده برداشت آماده پاسخ‌گویی مستقیم به شماست.' },
      { key: 'faq.side.f1.title', label: 'کادر پشتیبانی — گام ۱ عنوان', type: 'text', default: 'دوره‌ها را ببینید' },
      { key: 'faq.side.f1.text', label: 'کادر پشتیبانی — گام ۱ متن', type: 'text', default: 'اگر آماده ورود به مسیر آموزشی هستید، از صفحهٔ دوره‌ها ثبت‌نام را آغاز کنید.' },
      { key: 'faq.side.f2.title', label: 'کادر پشتیبانی — گام ۲ عنوان', type: 'text', default: 'با پشتیبانی تماس بگیرید' },
      { key: 'faq.side.f2.text', label: 'کادر پشتیبانی — گام ۲ متن', type: 'text', default: 'برای سؤال‌های اختصاصی، ارتباط مستقیم سریع‌ترین راه است.' },

      // گروه‌های سؤالات متداول — هر خط یک مورد به شکل «سؤال | پاسخ»
      { key: 'faq.g1.title', label: 'گروه ۱ — عنوان', type: 'text', default: 'ثبت‌نام و پذیرش' },
      { key: 'faq.g1.items', label: 'گروه ۱ — سؤال‌ها (هر خط: سؤال | پاسخ)', type: 'list', default: 'آیا آموزشگاه واقعاً رایگان است؟ | بله. آموزش دوره‌ها رایگان است و تنها هزینه‌های اجرایی مانند اجاره لوکیشن، پلاتو یا موارد اعلام‌شده پیش از شروع دوره توسط هنرجو پرداخت می‌شود.\nچگونه ثبت‌نام کنم؟ | از طریق فرم ثبت‌نام سایت یا ارسال عدد ۱ به دایرکت اینستاگرام. پس از ثبت‌نام، اطلاعات شما بررسی و در صورت تکمیل بودن، کارشناسان با شما تماس خواهند گرفت.\nچه مدت بعد از ثبت‌نام با من تماس می‌گیرید؟ | معمولاً در اولین فرصت و بر اساس زمان ثبت‌نام و ظرفیت دوره‌ها، کارشناسان با شما تماس می‌گیرند.\nآیا بدون هیچ سابقه بازیگری هم می‌توانم شرکت کنم؟ | بله. دوره‌های مقدماتی برای افرادی طراحی شده‌اند که هیچ تجربه قبلی در بازیگری ندارند.\nآیا محدودیت سنی برای ثبت‌نام وجود دارد؟ | خیر. افراد در رده‌های سنی مختلف می‌توانند در دوره‌های متناسب با شرایط خود شرکت کنند.' },
      { key: 'faq.g2.title', label: 'گروه ۲ — عنوان', type: 'text', default: 'دوره‌ها و برگزاری' },
      { key: 'faq.g2.items', label: 'گروه ۲ — سؤال‌ها (هر خط: سؤال | پاسخ)', type: 'list', default: 'کلاس‌ها در چه شهرهایی برگزار می‌شوند؟ | در حال حاضر دوره‌ها در دو شعبهٔ فعال، تهران و مازندران برگزار می‌شوند. اطلاعات زمان و محل هر دوره هنگام ثبت‌نام اعلام خواهد شد.\nآیا بعد از پایان دوره مدرک دریافت می‌کنم؟ | اطلاعات مربوط به گواهی پایان دوره و شرایط دریافت آن در زمان ثبت‌نام توسط کارشناسان توضیح داده می‌شود.\nآیا پس از پایان دوره امکان معرفی به پروژه‌های بازیگری وجود دارد؟ | هنرجویان مستعد پس از گذراندن دوره‌ها و بر اساس ارزیابی، ممکن است برای فعالیت‌ها و پروژه‌های مرتبط معرفی شوند. این موضوع به عملکرد هنرجو بستگی دارد و تضمینی نیست.' },
      { key: 'faq.g3.title', label: 'گروه ۳ — عنوان', type: 'text', default: 'پشتیبانی و ارتباط' },
      { key: 'faq.g3.items', label: 'گروه ۳ — سؤال‌ها (هر خط: سؤال | پاسخ)', type: 'list', default: 'اگر بعد از ثبت‌نام پاسخی دریافت نکردم چه کار کنم؟ | در صورت گذشت چند روز بدون دریافت تماس، از طریق چت آنلاین سایت، دایرکت اینستاگرام یا شماره پشتیبانی با ما در ارتباط باشید.\nسؤال من در این صفحه نیست، چه کار کنم؟ | از طریق چت آنلاین سایت، تماس تلفنی یا دایرکت اینستاگرام با پشتیبانی در ارتباط باشید. کارشناسان ما در سریع‌ترین زمان ممکن پاسخگوی شما خواهند بود.' },
    ],
  },
  {
    id: 'certificate',
    title: 'گواهینامه / آزمون فارغ‌التحصیلی',
    fields: [
      { key: 'certificate.tag', label: 'برچسب', type: 'text', default: 'گواهینامه' },
      { key: 'certificate.title', label: 'عنوان', type: 'text', default: 'آزمون فارغ‌التحصیلی' },
      { key: 'certificate.subtitle', label: 'زیرعنوان', type: 'text', default: 'ارزیابی نهایی و دریافت گواهینامه' },
      { key: 'certificate.heading', label: 'عنوان متن اصلی', type: 'text', default: 'مسیر دریافت گواهینامه' },
      { key: 'certificate.body', label: 'متن اصلی', type: 'textarea', default: 'پس از گذراندن مراحل آموزشی، هنرجو وارد ارزیابی نهایی می‌شود. این ارزیابی فقط یک امتحان تئوری نیست؛ عملکرد واقعی هنرجو در تمرین، اجرا و حضور گروهی بررسی می‌شود.' },
      { key: 'certificate.resultTag', label: 'برچسب کادر نتیجه', type: 'text', default: 'نتیجه نهایی' },
      { key: 'certificate.result', label: 'متن کادر نتیجهٔ نهایی', type: 'textarea', default: 'هنرجویان موفق، گواهینامه رسمی مسیر آموزشی خود را دریافت می‌کنند و برای مراحل بعدی معرفی و آماده‌سازی می‌شوند.' },
      { key: 'certificate.steps', label: 'مراحل (هر خط: عنوان | توضیح)', type: 'list', default: 'ارزیابی حضور و تمرین | بررسی استمرار، مشارکت و اجرای تمرین‌های دوره\nآزمون عملی | اجرای صحنه، بیان، بدن و تحلیل نقش مقابل تیم آموزشی\nجمع‌بندی نهایی | ثبت نتیجه، دریافت بازخورد و صدور گواهینامه برای افراد پذیرفته‌شده' },
      { key: 'certificate.slides', label: 'اسلایدشوی بالای صفحه (افزودن/حذف/جابه‌جایی عکس؛ خالی = بدون اسلایدشو)', type: 'images', default: '' },
    ],
  },
  {
    id: 'insurance',
    title: 'بیمهٔ هنرجویان',
    fields: [
      { key: 'insurance.tag', label: 'برچسب', type: 'text', default: 'ایمنی' },
      { key: 'insurance.title', label: 'عنوان', type: 'text', default: 'بیمه هنرجویان' },
      { key: 'insurance.subtitle', label: 'زیرعنوان', type: 'text', default: 'پوشش بیمه‌ای در دوره‌ها و اردوها' },
      { key: 'insurance.heading', label: 'عنوان متن اصلی', type: 'text', default: 'امنیت و آرامش هنرجو برای ما جدی است' },
      { key: 'insurance.body', label: 'متن اصلی', type: 'textarea', default: 'خانواده برداشت برای هنرجویان در برنامه‌های آموزشی، کلاس‌ها و اردوها پوشش بیمه‌ای و فرآیندهای مراقبتی در نظر می‌گیرد تا مسیر آموزش با اطمینان بیشتری طی شود.' },
      { key: 'insurance.items', label: 'کارت‌ها (هر خط: عنوان | توضیح)', type: 'list', default: 'کلاس‌ها | پوشش و ثبت اطلاعات هنرجویان برای حضور منظم در برنامه‌ها\nاردوها | توجه ویژه به ایمنی در برنامه‌های آموزشی کوتاه‌مدت و چندروزه\nپشتیبانی | اطلاع‌رسانی و همراهی تیم اجرایی در طول فعالیت‌های حضوری' },
      { key: 'insurance.slides', label: 'اسلایدشوی بالای صفحه (افزودن/حذف/جابه‌جایی عکس؛ خالی = بدون اسلایدشو)', type: 'images', default: '' },
    ],
  },
  // اطلاعات بیمه‌نامهٔ گروهیِ هنرجویان. این مقادیر فقط در پنل هنرجو (/dashboard/insurance) و
  // برای کاربرِ واردشده نمایش داده می‌شود، نه در صفحات عمومی سایت.
  {
    id: 'insurancePanel',
    title: 'بیمهٔ هنرجو — اطلاعات بیمه‌نامه (فقط در پنل هنرجو دیده می‌شود)',
    fields: [
      { key: 'insurancePanel.company', label: 'نام شرکت بیمه', type: 'text', default: '' },
      { key: 'insurancePanel.policyNo', label: 'شمارهٔ بیمه‌نامهٔ گروهی', type: 'text', default: '' },
      { key: 'insurancePanel.kind', label: 'نوع پوشش', type: 'text', default: 'بیمهٔ حوادث گروهی هنرجویان' },
      { key: 'insurancePanel.validFrom', label: 'اعتبار از تاریخ', type: 'text', default: '' },
      { key: 'insurancePanel.validTo', label: 'اعتبار تا تاریخ', type: 'text', default: '' },
      { key: 'insurancePanel.phone', label: 'شمارهٔ تماس فوری بیمه (فقط رقم؛ خالی = شمارهٔ آموزشگاه)', type: 'text', default: '' },
      { key: 'insurancePanel.intro', label: 'توضیح بالای صفحه', type: 'textarea', default: 'در تمام مدتی که در آموزشگاه در حال آموزش هستید، تحت پوشش بیمهٔ حوادث گروهی آموزشگاه قرار دارید. این پوشش شامل کلاس‌ها، اردوها و برنامه‌های اجرایی آموزشگاه می‌شود.' },
      { key: 'insurancePanel.coverage', label: 'پوشش‌ها (هر خط: عنوان | توضیح)', type: 'list', default: 'حوادث حین کلاس | جبران هزینه‌های پزشکی ناشی از حادثه در ساعات کلاس و کارگاه\nحوادث اردو و آفیش | پوشش برنامه‌های آموزشی کوتاه‌مدت و چندروزهٔ خارج از آموزشگاه\nهزینهٔ پزشکی | پرداخت هزینهٔ درمان بر اساس سقف تعیین‌شده در بیمه‌نامه' },
      { key: 'insurancePanel.steps', label: 'مراحل استفاده از بیمه (هر خط یک مرحله)', type: 'list', default: 'بلافاصله بعد از حادثه، موضوع را به مسئول کلاس یا پشتیبانی آموزشگاه اطلاع بدهید.\nدر مراجعه به مرکز درمانی، حتماً اصل مدارک و صورت‌حساب‌ها را نگه دارید.\nگواهی پزشک، شرح حادثه و مدارک هزینه را به آموزشگاه تحویل بدهید.\nآموزشگاه پرونده را با شمارهٔ بیمه‌نامهٔ گروهی به شرکت بیمه ارسال و پیگیری می‌کند.' },
      { key: 'insurancePanel.note', label: 'یادداشت پایین صفحه', type: 'textarea', default: 'مهلت اعلام حادثه به شرکت بیمه محدود است؛ هرچه زودتر اطلاع بدهید، پیگیری پرونده ساده‌تر است.' },
    ],
  },
  {
    id: 'onlineLearning',
    title: 'صفحهٔ دورهٔ جامع غیر حضوری (یادگیری آنلاین)',
    fields: [
      { key: 'online.tag', label: 'برچسب', type: 'text', default: 'آموزش آنلاین' },
      { key: 'online.title', label: 'عنوان', type: 'text', default: 'یادگیری آنلاین' },
      { key: 'online.subtitle', label: 'زیرعنوان', type: 'text', default: 'منابع آموزشی برای تمرین در خانه' },
      { key: 'online.heading', label: 'عنوان متن اصلی', type: 'text', default: 'تمرین‌های مکمل برای رشد مستمر' },
      { key: 'online.body', label: 'متن اصلی', type: 'textarea', default: 'در این بخش آموزش‌های آنلاین، تمرین‌های بیان، بدن و تحلیل متن برای هنرجویان منتشر می‌شود تا مسیر آموزش فقط به کلاس محدود نماند.' },
      { key: 'online.lessons', label: 'کارت‌های تمرین (هر خط: عنوان | توضیح)', type: 'list', default: 'تمرین بیان | تمرین‌های روزانه برای وضوح صدا، ریتم و کنترل نفس\nتمرین بدن | آمادگی بدنی، حضور صحنه و هماهنگی حرکت\nتحلیل متن | خواندن درست دیالوگ، شناخت کنش و ساخت شخصیت\nتمرین مقابل دوربین | آشنایی با قاب، نگاه، سکوت و بازی مینیمال' },
      { key: 'online.courses.heading', label: 'عنوان بخش دوره‌های آنلاین', type: 'text', default: 'دوره‌های آنلاین' },
      { key: 'online.videos.heading', label: 'عنوان بخش ویدیوها', type: 'text', default: 'ویدیوهای دورهٔ آنلاین' },
      { key: 'online.slides', label: 'اسلایدشوی بالای صفحه (افزودن/حذف/جابه‌جایی عکس؛ خالی = بدون اسلایدشو)', type: 'images', default: '' },
    ],
  },
  {
    id: 'blog',
    title: 'مجله برداشت',
    fields: [
      { key: 'blog.tag', label: 'برچسب', type: 'text', default: 'مطالب آموزشی' },
      { key: 'blog.title', label: 'عنوان', type: 'text', default: 'مجله برداشت' },
      { key: 'blog.subtitle', label: 'زیرعنوان', type: 'text', default: 'مطالب آموزشی درباره بازیگری و سینما' },
      { key: 'blog.slides', label: 'اسلایدشوی بالای صفحه (افزودن/حذف/جابه‌جایی عکس؛ خالی = بدون اسلایدشو)', type: 'images', default: '' },
    ],
  },
  {
    id: 'register',
    title: 'ثبت‌نام رایگان',
    fields: [
      { key: 'register.tag', label: 'برچسب بالای عنوان', type: 'text', default: 'عضویت رایگان' },
      { key: 'register.title', label: 'عنوان', type: 'text', default: 'ثبت‌نام در خانواده برداشت' },
      { key: 'register.subtitle', label: 'زیرعنوان', type: 'text', default: 'درخواست عضویت خود را ثبت کنید تا تیم ما برای ادامه مسیر آموزشی با شما در ارتباط باشد.' },
      { key: 'register.side.heading', label: 'عنوان کادر کناری', type: 'text', default: 'شروع مسیر بازیگری بدون مانع مالی' },
      { key: 'register.side.text', label: 'متن کادر کناری', type: 'textarea', default: 'اگر می‌خواهید به‌صورت جدی وارد مسیر آموزش بازیگری شوید، این فرم اولین قدم برای ارتباط با تیم خانواده برداشت است.' },
    ],
  },
  {
    id: 'application',
    title: 'صفحهٔ اپلیکیشن',
    fields: [
      { key: 'application.tag', label: 'برچسب بالای صفحه', type: 'text', default: 'اپلیکیشن خانواده برداشت' },
      { key: 'application.title', label: 'عنوان اصلی', type: 'text', default: 'خانواده برداشت، همیشه همراه شما' },
      { key: 'application.intro', label: 'متن معرفی', type: 'textarea', default: 'اپلیکیشن را روی گوشی خود نصب کنید تا سریع‌تر به دوره‌ها، حساب کاربری و جامعهٔ برداشت دسترسی داشته باشید.' },
      { key: 'application.android.platform', label: 'کارت اندروید — برچسب', type: 'text', default: 'اندروید' },
      { key: 'application.android.title', label: 'کارت اندروید — عنوان', type: 'text', default: 'دریافت برای Android' },
      { key: 'application.android.text', label: 'کارت اندروید — متن', type: 'textarea', default: 'می‌توانید اپلیکیشن را مستقیم دریافت کنید یا از کافه‌بازار نصب کنید.' },
      { key: 'application.android.direct', label: 'دکمهٔ دانلود مستقیم', type: 'text', default: 'دانلود مستقیم APK' },
      { key: 'application.android.bazaar', label: 'دکمهٔ کافه‌بازار', type: 'text', default: 'دانلود از کافه‌بازار' },
      { key: 'application.android.bazaarUrl', label: 'نشانی صفحهٔ کافه‌بازار', type: 'text', default: 'https://cafebazaar.ir/app/com.bardashtt.app' },
      { key: 'application.android.apkUrl', label: 'نشانی فایل APK', type: 'text', default: 'https://github.com/yaasernazarii-ship-it/bardashtt/releases/download/v1.0.0/bardashtt.apk' },
      { key: 'application.ios.icon', label: 'کارت iOS — آیکون اپ روی گوشی', type: 'image', default: '/pwa-192.png' },
      { key: 'application.ios.platform', label: 'کارت iOS — برچسب', type: 'text', default: 'iPhone و iPad' },
      { key: 'application.ios.title', label: 'کارت iOS — عنوان', type: 'text', default: 'افزودن به صفحهٔ اصلی' },
      { key: 'application.ios.text', label: 'کارت iOS — متن', type: 'textarea', default: 'برای نصب اپلیکیشن روی iPhone یا iPad، راهنمای زیر را باز کنید.' },
      { key: 'application.ios.guide', label: 'دکمهٔ راهنمای iOS', type: 'text', default: 'راهنمای نصب در iOS' },
      { key: 'application.ios.steps', label: 'راهنمای iOS — مراحل (هر مورد یک خط)', type: 'list', default: 'سایت را در مرورگر Safari باز کنید.\nدر پایین Safari، دکمهٔ Share را بزنید.\nگزینهٔ Add to Home Screen را انتخاب کنید.\nروی Add بزنید تا آیکون خانواده برداشت به صفحهٔ اصلی اضافه شود.' },
    ],
  },
  {
    id: 'pageHeaders',
    title: 'عکس‌های پس‌زمینهٔ هدر صفحه‌ها',
    fields: [
      { key: 'header.news.slides', label: 'اخبار — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.blog.slides', label: 'مجله — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.gallery.slides', label: 'گالری — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.actors.slides', label: 'بازیگران — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.online-learning.slides', label: 'یادگیری آنلاین — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.social-responsibility.slides', label: 'مسئولیت اجتماعی — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.works-output.slides', label: 'خروجی خانواده برداشت — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.works-advertising.slides', label: 'تولیدات تبلیغاتی — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.works-resume.slides', label: 'پشتوانه علمی و هنری — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.faq.slides', label: 'سؤالات متداول — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.register.slides', label: 'ثبت‌نام — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.auth.slides', label: 'ورود — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.audition.slides', label: 'آزمون بازیگری — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.certificate.slides', label: 'گواهینامه — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.insurance.slides', label: 'بیمه — عکس‌های اسلایدی هدر', type: 'images', default: '' },
      { key: 'header.application.slides', label: 'اپلیکیشن — عکس‌های اسلایدی هدر', type: 'images', default: '' },
    ],
  },
  {
    id: 'contact',
    title: 'اطلاعات تماس (مشترک همهٔ صفحات)',
    fields: [
      { key: 'contact.phone', label: 'شمارهٔ تماس', type: 'text', default: '02191090934' },
      { key: 'contact.phoneLabel', label: 'برچسب کادر تماس (صفحهٔ اصلی)', type: 'text', default: 'تماس مستقیم' },
      { key: 'contact.tehranLabel', label: 'نام شعبهٔ تهران', type: 'text', default: 'شعبهٔ تهران' },
      { key: 'contact.tehranAddress', label: 'نشانی شعبهٔ تهران', type: 'text', default: 'تهران، میدان فاطمی' },
      { key: 'contact.mazandaranLabel', label: 'نام شعبهٔ مازندران', type: 'text', default: 'شعبهٔ مازندران' },
      { key: 'contact.mazandaranAddress', label: 'نشانی شعبهٔ مازندران', type: 'text', default: 'ساری، بلوار طالقانی، روبه‌روی شهابی، طالقانی ۱۰، خانهٔ برداشت' },
      { key: 'contact.instagramLabel', label: 'برچسب اینستاگرام', type: 'text', default: 'اینستاگرام' },
      { key: 'contact.baleLabel', label: 'برچسب کانال بله', type: 'text', default: 'کانال بله' },
      { key: 'contact.instagram', label: 'اینستاگرام (نام کاربری)', type: 'text', default: '@bardashtt' },
      { key: 'contact.instagramUrl', label: 'اینستاگرام (لینک کامل)', type: 'text', default: 'https://instagram.com/bardashtt' },
      { key: 'contact.bale', label: 'کانال بله (نام کاربری)', type: 'text', default: '@bardasht_family' },
      { key: 'contact.baleUrl', label: 'کانال بله (لینک کامل)', type: 'text', default: 'https://ble.ir/bardasht_family' },
    ],
  },
  {
    id: 'coursesChart',
    title: 'چارت دوره‌ها (جزئیات هر دوره)',
    fields: [
      { key: 'courses.panel.listHeading', label: 'عنوان فهرست سرفصل‌ها', type: 'text', default: 'آنچه یاد می‌گیرید' },
      // کادر بزرگ ثبت‌نام حذف شد و جای دکمه به نوار عنوان بالای صفحه رفت؛ کلیدها هم عوض
      // شدند تا متنِ تازه بدون نیاز به ویرایش دستیِ مقدارهای قدیمی در پنل نمایش داده شود.
      { key: 'courses.cta.button', label: 'دکمهٔ ثبت‌نام بالای صفحه — متن', type: 'text', default: 'ثبت‌نام در دوره‌های بازیگری' },
      { key: 'courses.cta.note', label: 'دکمهٔ ثبت‌نام بالای صفحه — توضیح کوتاه زیر دکمه', type: 'textarea', default: 'تمام دوره‌های اصلی خانواده برداشت بدون شهریه برگزار می‌شود.' },

      { key: 'course.c1.title', label: 'دورهٔ ۱ — نام', type: 'text', default: 'مقدماتی' },
      { key: 'course.c1.sub', label: 'دورهٔ ۱ — زیرعنوان', type: 'text', default: 'شروع مسیر' },
      { key: 'course.c1.desc', label: 'دورهٔ ۱ — توضیح', type: 'textarea', default: 'ورود به دنیای بازیگری، کشف استعداد درونی و پرورش بیان، بدن، خلاقیت و تمرکز.' },
      { key: 'course.c1.items', label: 'دورهٔ ۱ — سرفصل‌ها (هر مورد یک خط)', type: 'list', default: 'شناخت استعداد درونی\nبیان\nبدن\nخلاقیت\nتمرکز' },

      { key: 'course.c2.title', label: 'دورهٔ ۲ — نام', type: 'text', default: 'تکمیلی' },
      { key: 'course.c2.sub', label: 'دورهٔ ۲ — زیرعنوان', type: 'text', default: 'عمق مهارت' },
      { key: 'course.c2.desc', label: 'دورهٔ ۲ — توضیح', type: 'textarea', default: 'تعمیق مهارت‌ها با متدهای حرفه‌ای بازیگری و ساخت و تحلیل شخصیت.' },
      { key: 'course.c2.items', label: 'دورهٔ ۲ — سرفصل‌ها (هر مورد یک خط)', type: 'list', default: 'متد اکتینگ لی استراسبرگ\nمتد پنج سؤال طلایی\nتحلیل شخصیت\nشخصیت‌پردازی\nمنحنی شخصیت\nتیپ‌سازی' },

      { key: 'course.c3.title', label: 'دورهٔ ۳ — نام', type: 'text', default: 'اردو' },
      { key: 'course.c3.sub', label: 'دورهٔ ۳ — زیرعنوان', type: 'text', default: 'تجربه عملی' },
      { key: 'course.c3.desc', label: 'دورهٔ ۳ — توضیح', type: 'textarea', default: 'اردوهای آموزشی برای زیستن با شخصیت و تجربه‌ی فضای واقعی تولید فیلم.' },
      { key: 'course.c3.items', label: 'دورهٔ ۳ — سرفصل‌ها (هر مورد یک خط)', type: 'list', default: 'زیست با شخصیت\nکار گروهی\nآشنایی با قوانین تولید فیلم\nاتودهای گروهی' },

      { key: 'course.c4.title', label: 'دورهٔ ۴ — نام', type: 'text', default: 'پیشرفته' },
      { key: 'course.c4.sub', label: 'دورهٔ ۴ — زیرعنوان', type: 'text', default: 'حرفه‌ای شدن' },
      { key: 'course.c4.desc', label: 'دورهٔ ۴ — توضیح', type: 'textarea', default: 'بازیگری حرفه‌ای مقابل دوربین و شناخت زبان فنی و روانی سینما.' },
      { key: 'course.c4.items', label: 'دورهٔ ۴ — سرفصل‌ها (هر مورد یک خط)', type: 'list', default: 'بازی در قاب سینما\nشناخت لنزها\nتدوین برای بازیگر\nزبان مشترک با کارگردان و عوامل\nشناخت جایگاه‌ها در سینما\nروان‌شناسی بازیگر و کارگردان' },

      { key: 'course.c5.title', label: 'دورهٔ ۵ — نام', type: 'text', default: 'فیلمسازی' },
      { key: 'course.c5.sub', label: 'دورهٔ ۵ — زیرعنوان', type: 'text', default: 'زبان سینما' },
      { key: 'course.c5.desc', label: 'دورهٔ ۵ — توضیح', type: 'textarea', default: 'تجربه‌ی کامل ساخت و بازی در فیلم، از ایده تا اجرا.' },
      { key: 'course.c5.items', label: 'دورهٔ ۵ — سرفصل‌ها (هر مورد یک خط)', type: 'list', default: 'ساخت و بازی در فیلم' },
    ],
  },
  {
    id: 'news',
    title: 'صفحهٔ اخبار و مطالب',
    fields: [
      { key: 'news.tag', label: 'برچسب', type: 'text', default: 'مطالب' },
      { key: 'news.title', label: 'عنوان', type: 'text', default: 'اخبار و مطالب' },
      { key: 'news.subtitle', label: 'زیرعنوان', type: 'text', default: 'آخرین اخبار، مطالب و ویدیوهای خانواده برداشت' },
      { key: 'news.empty', label: 'متن حالت خالی', type: 'text', default: 'هنوز مطلبی منتشر نشده است.' },
      { key: 'news.slides', label: 'اسلایدشوی بالای صفحه (افزودن/حذف/جابه‌جایی عکس؛ خالی = بدون اسلایدشو)', type: 'images', default: '' },
    ],
  },
  {
    id: 'actors',
    title: 'صفحهٔ بانک بازیگران',
    fields: [
      { key: 'actors.tag', label: 'برچسب', type: 'text', default: 'بازیگران' },
      { key: 'actors.title', label: 'عنوان', type: 'text', default: 'بانک بازیگران' },
      { key: 'actors.subtitle', label: 'زیرعنوان', type: 'text', default: 'رزومه بازیگران خانواده برداشت؛ قابل مشاهده برای همه' },
      { key: 'actors.empty', label: 'متن حالت خالی', type: 'text', default: 'هنوز رزومه‌ای برای نمایش عمومی ثبت نشده است.' },
      { key: 'actors.slides', label: 'اسلایدشوی بالای صفحه (افزودن/حذف/جابه‌جایی عکس؛ خالی = بدون اسلایدشو)', type: 'images', default: '' },
    ],
  },
  {
    id: 'socialResponsibility',
    title: 'صفحهٔ مسئولیت اجتماعی',
    fields: [
      { key: 'sr.tag', label: 'برچسب', type: 'text', default: 'خانواده برداشت' },
      { key: 'sr.title', label: 'عنوان', type: 'text', default: 'مسئولیت اجتماعی' },
      { key: 'sr.subtitle', label: 'زیرعنوان', type: 'text', default: 'فعالیت‌های فرهنگی و اجتماعی خانواده برداشت' },
      { key: 'sr.slides', label: 'اسلایدشوی بالای صفحه (افزودن/حذف/جابه‌جایی عکس؛ خالی = بدون اسلایدشو)', type: 'images', default: '' },
    ],
  },
  {
    id: 'works',
    title: 'صفحه‌های آثار و تولیدات',
    fields: [
      // تولیدات تبلیغاتی
      { key: 'works.adv.tag', label: 'تبلیغات — برچسب', type: 'text', default: 'تبلیغات' },
      { key: 'works.adv.title', label: 'تبلیغات — عنوان', type: 'text', default: 'تولیدات تبلیغاتی' },
      { key: 'works.adv.subtitle', label: 'تبلیغات — زیرعنوان', type: 'text', default: 'پروژه‌های تبلیغاتی و ویدیویی' },
      { key: 'works.adv.intro', label: 'تبلیغات — متن معرفی', type: 'textarea', default: 'در این بخش تولیدات تبلیغاتی و پروژه‌های ویدیویی خانواده برداشت معرفی می‌شود.' },
      { key: 'works.adv.slides', label: 'تبلیغات — اسلایدشوی بالای صفحه (خالی = بدون اسلایدشو)', type: 'images', default: '' },
      // خروجی خانواده برداشت
      { key: 'works.output.tag', label: 'خروجی — برچسب', type: 'text', default: 'آثار' },
      { key: 'works.output.title', label: 'خروجی — عنوان', type: 'text', default: 'خروجی خانواده برداشت' },
      { key: 'works.output.subtitle', label: 'خروجی — زیرعنوان', type: 'text', default: 'نتایج آموزشی و هنری هنرجویان' },
      { key: 'works.output.intro', label: 'خروجی — متن معرفی', type: 'textarea', default: 'در این بخش خروجی‌های آموزشی، تمرین‌ها و آثار هنرجویان خانواده برداشت معرفی می‌شود.' },
      { key: 'works.output.slides', label: 'خروجی — اسلایدشوی بالای صفحه (خالی = بدون اسلایدشو)', type: 'images', default: '' },
      // پشتوانه علمی و هنری
      { key: 'works.resume.tag', label: 'پشتوانه — برچسب', type: 'text', default: 'رزومه' },
      { key: 'works.resume.title', label: 'پشتوانه — عنوان', type: 'text', default: 'پشتوانه علمی و هنری' },
      { key: 'works.resume.subtitle', label: 'پشتوانه — زیرعنوان', type: 'text', default: 'رزومه، افتخارات و تجربه‌های آموزشی' },
      { key: 'works.resume.intro', label: 'پشتوانه — متن معرفی', type: 'textarea', default: 'پشتوانه علمی، آموزشی و هنری خانواده برداشت و تیم آموزشی در این بخش ارائه می‌شود.' },
      { key: 'works.resume.slides', label: 'پشتوانه — اسلایدشوی بالای صفحه (خالی = بدون اسلایدشو)', type: 'images', default: '' },
    ],
  },
  {
    id: 'common',
    title: 'کادر دعوت به اقدام (مشترک صفحات)',
    fields: [
      { key: 'common.cta.heading', label: 'عنوان', type: 'text', default: 'برای شروع آماده‌اید؟' },
      { key: 'common.cta.text', label: 'متن', type: 'textarea', default: 'دوره‌های خانواده برداشت رایگان است. برای دیدن دوره‌ها و شروع ثبت‌نام، به صفحهٔ دوره‌ها بروید.' },
      { key: 'common.cta.primary', label: 'دکمهٔ اصلی', type: 'text', default: 'مشاهده دوره‌ها' },
      { key: 'common.cta.secondary', label: 'دکمهٔ تماس', type: 'text', default: 'تماس مستقیم' },
    ],
  },
  {
    id: 'bookPromo',
    title: 'پنجرهٔ پیشنهاد کتاب هنگام ورود به سایت',
    fields: [
      { key: 'bookPromo.enabled', label: 'نمایش پنجره (برای خاموش‌کردن بنویسید: خاموش)', type: 'text', default: 'روشن' },
      { key: 'bookPromo.badge', label: 'برچسب بالای پنجره', type: 'text', default: 'پیشنهاد ویژه' },
      { key: 'bookPromo.heading', label: 'عنوان پنجره', type: 'text', default: 'کتابی که برای تو نوشته‌ایم' },
      { key: 'bookPromo.text', label: 'متن کوتاه زیر عنوان', type: 'textarea', default: 'قبل از شروع گشت‌وگذار در سایت، نگاهی به کتاب خانواده برداشت بینداز.' },
      { key: 'bookPromo.cta', label: 'متن دکمهٔ اصلی', type: 'text', default: 'معرفی و خرید کتاب' },
      { key: 'bookPromo.dismiss', label: 'متن دکمهٔ بستن', type: 'text', default: 'بعداً' },
      { key: 'bookPromo.delay', label: 'چند ثانیه بعد از ورود نمایش داده شود', type: 'text', default: '4' },
      { key: 'bookPromo.repeatDays', label: 'بعد از بستن، تا چند روز دیگر نشان داده نشود', type: 'text', default: '7' },
    ],
  },
  {
    id: 'purchaseSms',
    title: 'پیامک تأیید خرید (به خودِ خریدار)',
    fields: [
      { key: 'purchaseSms.enabled', label: 'ارسال پیامک پس از خرید (برای خاموش‌کردن بنویسید: خاموش)', type: 'text', default: 'روشن' },
      { key: 'purchaseSms.book', label: 'متن پیامک خرید کتاب — می‌توانید از {نام} {عنوان} {تعداد} {مبلغ} {کدپیگیری} استفاده کنید', type: 'textarea', default: '{نام} عزیز، خرید کتاب {عنوان} ثبت شد.\nمبلغ: {مبلغ} تومان\nکد پیگیری: {کدپیگیری}\nبه‌زودی ارسال می‌شود.\nخانواده برداشت' },
      { key: 'purchaseSms.course', label: 'متن پیامک خرید دوره و پرداخت فاکتور — می‌توانید از {نام} {عنوان} {مبلغ} {کدپیگیری} استفاده کنید', type: 'textarea', default: '{نام} عزیز، پرداخت شما با موفقیت ثبت شد.\nبابت: {عنوان}\nمبلغ: {مبلغ} تومان\nکد پیگیری: {کدپیگیری}\nخانواده برداشت' },
      { key: 'purchaseSms.paymentLink', label: 'متن پیامک فاکتور پرداخت‌نشده (لینک پرداخت) — {نام} {عنوان} {مبلغ} {کدپیگیری} که همان لینک پرداخت است', type: 'textarea', default: '{نام} عزیز، برای شما صورتحساب ثبت شد.\nبابت: {عنوان}\nمبلغ: {مبلغ} تومان\nپرداخت آنلاین: {کدپیگیری}\nخانواده برداشت' },
    ],
  },
  {
    id: 'resumeInviteSms',
    title: 'پیامک دعوت به ساخت رزومه (برای حساب‌های هنرجویی)',
    fields: [
      { key: 'resumeInviteSms.enabled', label: 'ارسال دعوت (برای خاموش‌کردن بنویسید: خاموش)', type: 'text', default: 'روشن' },
      { key: 'resumeInviteSms.text', label: 'متن پیامک دعوت — می‌توانید از {نام} و {لینک} استفاده کنید', type: 'textarea', default: '{نام} عزیز، رزومهٔ بازیگری‌ات در سایت برداشت هنوز ساخته نشده است.\nبا چند دقیقه وقت، معرفی و عکس‌هایت را تکمیل کن تا در بانک بازیگران دیده شوی:\n{لینک}\nخانواده برداشت' },
    ],
  },
  {
    id: 'resumeRules',
    title: 'قوانین عکس و اتود رزومه (صفحه‌ای که هنرجو پیش از بارگذاری می‌بیند)',
    fields: [
      { key: 'resumeRules.heading', label: 'عنوان صفحهٔ قوانین', type: 'text', default: 'قوانین عکس و اتود رزومه' },
      { key: 'resumeRules.intro', label: 'متن آغازین', type: 'text', default: 'پیش از بارگذاری، این موارد را رعایت کنید.' },
      { key: 'resumeRules.accept', label: 'متن دکمهٔ پذیرش', type: 'text', default: 'قوانین را خواندم و می‌پذیرم' },
      {
        key: 'resumeRules.body',
        label: 'متن کامل قوانین — هر خط یک بند؛ خطی که با «## » شروع شود عنوان بخش است و با «**...**» پررنگ می‌شود',
        type: 'textarea',
        default: [
          '## عکس‌های معرفی',
          '**۱. قاب تصویر: Medium Close-Up**',
          '**۲. پوشش و حجاب**',
          'آقایان: لباس رسمی، بدون کلاه و عینک آفتابی.',
          'خانم‌ها: حجاب کامل اسلامی؛ مقنعه یا شال با پوشش سر و گردن. آرایش غلیظ، لباس تنگ و رنگ‌های جیغ پذیرفته نمی‌شود.',
          '**۳. پس‌زمینه**',
          'ساده و روشن، ترجیحاً دیوار یکدست. بدون شلوغی، افراد دیگر و نوشته.',
          '**۴. نور و کیفیت**',
          'نور یکدست روی صورت، بدون سایهٔ سنگین. عکس واضح و بدون تاری. عکس آینه‌ای، فیلترشده و اسکرین‌شات پذیرفته نمی‌شود.',
          '**۵. سه زاویهٔ لازم**',
          'تمام‌رخ، نیم‌رخ و سه‌رخ.',
          '**۶. حالت چهره**',
          'آقایان: تمام‌رخ، نیم‌رخ و سه‌رخ — هم با ریش، هم بی‌ریش. هر کدام را انتخاب کردید، در همهٔ عکس‌ها یکدست باشد.',
          'خانم‌ها: تمام‌رخ، نیم‌رخ و سه‌رخ — هم با میکاپ، هم بدون میکاپ.',
          '**۷. عکس نامناسب**',
          'عکس با مضمون نامناسب، تصویر افراد دیگر، یا چهرهٔ ویرایش‌شده پذیرفته نمی‌شود.',
          '## اتود (نمونه‌کار)',
          '**۸. حداقل دو اتود لازم است**',
          'دو اتود باید از خودتان باشد.',
          '**۹. کیفیت اتود**',
          'تصویر واضح، صدا واضح (برای ویدئو)، بدون موسیقی زمینهٔ بلند. اتود باید کار خودِ شما باشد.',
          '**۱۰. حجم ویدئو**',
          'تا ۲۰۰ مگابایت.',
        ].join('\n'),
      },
    ],
  },
  {
    id: 'growthPath',
    title: 'صفحهٔ مسیر رشد هنرجو (معرفی قابلیت‌ها برای سایت)',
    fields: [
      { key: 'growthPath.tag', label: 'برچسب بالای صفحه', type: 'text', default: 'مسیر آموزشی' },
      { key: 'growthPath.title', label: 'عنوان صفحه', type: 'text', default: 'مسیر رشد هنرجو' },
      { key: 'growthPath.subtitle', label: 'زیرعنوان صفحه', type: 'text', default: 'از علاقه تا تجربهٔ واقعی بازیگری — قدم‌به‌قدم، قابل دیدن و قابل اندازه‌گیری.' },
      { key: 'growthPath.leadEyebrow', label: 'برچسب بخش اول', type: 'text', default: 'در یک نگاه' },
      { key: 'growthPath.leadTitle', label: 'عنوان بخش اول', type: 'text', default: 'وضعیت کل آموزشگاه روی یک صفحه' },
      { key: 'growthPath.intro', label: 'متن آغازین', type: 'textarea', default: 'مسیر رشد هنرجو یک دفترچهٔ زندهٔ پیشرفت است؛ نه فهرست اسم و شماره. هر هنرجو یک پروندهٔ کاری دارد که از روز اول تا رسیدن به صحنه، قدم‌به‌قدم با او همراه است. مدیر آموزش صبح یک نگاه به صفحه می‌اندازد و در چند ثانیه می‌فهمد امروز باید پیگیر چه کسی باشد.' },
      { key: 'growthPath.statuses', label: 'چهار وضعیت (هر خط: عنوان | توضیح)', type: 'list', default: 'همهٔ هنرجویان | تصویر کامل آموزشگاه در یک عدد.\nروند فعالیت مطلوب | کسانی که در مسیر درست و پیوسته هستند.\nنیازمند توجه | کسانی که سرعتشان کم شده یا تمرینی عقب افتاده.\nغیرفعال | کسانی که مدتی است از مسیر فاصله گرفته‌اند.' },
      { key: 'growthPath.dossierEyebrow', label: 'برچسب بخش دوم', type: 'text', default: 'پروندهٔ هر هنرجو' },
      { key: 'growthPath.dossierTitle', label: 'عنوان بخش دوم', type: 'text', default: 'شش دفتر در یک صفحه' },
      { key: 'growthPath.dossierIntro', label: 'توضیح بخش دوم', type: 'textarea', default: 'با کلیک روی هر هنرجو، پروندهٔ کاملش باز می‌شود: هدف‌ها، عادت‌ها، کارها، تمرین‌ها، ارزیابی مهارت‌ها و یادداشت‌های مربی.' },
      { key: 'growthPath.dossier', label: 'شش دفتر (هر خط: عنوان | توضیح)', type: 'list', default: 'هدف‌ها | هدف‌های کوتاه‌مدت و بلندمدت با اولویت و وضعیت. هر هدف می‌تواند به سنگ‌نشان و کارهای کوچک‌تر وصل شود و درصد پیشرفتش خودکار حساب می‌شود؛ هنرجو همیشه می‌داند کجای مسیر است و برای چه چیزی تلاش می‌کند.\nعادت‌ها | قلب سیستم. هر عادت را می‌شود «هر روز»، «روزهای مشخص هفته»، «چند بار در هفته» یا «چند بار در ماه» تعریف کرد؛ مثلاً «تمرین بیان، سه روز در هفته». پایبندی، زنجیرهٔ روزهای پیوسته و بهترین رکورد هنرجو نگه داشته می‌شود و استمرار از یک آرزو به یک عدد قابل دیدن تبدیل می‌شود.\nکارها | کارهای روزانه و کوتاه که هنرجو تیک می‌زند و نرخ انجام‌شدنشان اندازه‌گیری می‌شود.\nتمرین‌ها | تمرین با عنوان، توضیح و مهلت تعریف می‌شود؛ هنرجو تحویلش می‌دهد و مربی با یک کادر بازخورد آن را «تأیید» یا «نیازمند اصلاح» می‌کند. بازخورد قبلی همیشه جلوی چشم می‌ماند تا چرخهٔ تمرین، بازخورد و اصلاح واقعاً بسته شود.\nارزیابی مهارت‌ها | ده محور تخصصی بازیگری: بازیگری در دوربین، بیان و صدا، حرکت و بدن، حس‌گیری و کنش، حافظهٔ حسی و تمرکز، تحلیل نقش و متن، ایمپرویزیشن، کار تیمی در پلاتو، انضباط کلاسی و تمرین، و پیشرفت کلی. هر مهارت از ۰ تا ۱۰۰ امتیاز می‌گیرد و تاریخچهٔ همهٔ ارزیابی‌ها می‌ماند، پس روند رشد در طول ماه‌ها دیده می‌شود.\nیادداشت‌های مربی | جایی خصوصی برای ثبت نکته‌های آموزشی، حساسیت‌های هنرجو و آن چیزهایی که در پروندهٔ رسمی نمی‌نشیند ولی مربی خوب باید بداند.' },
      { key: 'growthPath.image', label: 'تصویر داشبورد مسیر رشد (خالی = نمایش داده نشود)', type: 'image', default: '/growth-path-dashboard.webp' },
      { key: 'growthPath.imageTitle', label: 'تصویر — عنوان بخش', type: 'text', default: 'داشبورد مسیر رشد هنرجو' },
      { key: 'growthPath.imageAlt', label: 'تصویر — متن جایگزین برای گوگل و صفحه‌خوان', type: 'text', default: 'نمای داشبورد مسیر رشد هنرجو در خانواده برداشت: درصد پیشرفت کلی، نمودار مهارت‌های بازیگری، عادت‌های روزانه، زنجیرهٔ روزهای پیوسته، تقویم تمرین و بازخورد مربی' },
      { key: 'growthPath.imageCaption', label: 'تصویر — توضیح زیر عکس', type: 'text', default: 'همان صفحه‌ای که هنرجو هر روز می‌بیند: پیشرفت کلی، ده مهارت بازیگری، عادت‌های امروز، تقویم تمرین و بازخورد مربی در یک نگاه.' },
      { key: 'growthPath.factsEyebrow', label: 'برچسب «در یک نگاه»', type: 'text', default: 'خلاصه' },
      { key: 'growthPath.factsTitle', label: 'عنوان «در یک نگاه»', type: 'text', default: 'مسیر رشد هنرجو در چند خط' },
      { key: 'growthPath.facts', label: 'نکته‌های خلاصه (هر خط: عنوان | توضیح)', type: 'list', default: 'شش دفتر در یک پرونده | هدف‌ها، عادت‌ها، کارها، تمرین‌ها، ارزیابی مهارت‌ها و یادداشت‌های مربی.\nده محور ارزیابی بازیگری | از بازیگری در دوربین و بیان و صدا تا تحلیل نقش، ایمپرویزیشن و کار تیمی در پلاتو.\nچرخهٔ بستهٔ بازخورد | هنرجو تمرین را تحویل می‌دهد، مربی تأیید یا اصلاح می‌خواهد و بازخورد در پرونده می‌ماند.\nوضعیت خودکار هنرجو | فعال، نیازمند توجه یا غیرفعال، بر اساس فعالیت واقعی و تمرین‌های عقب‌افتاده.\nنمای هنرجو و مربی | هنرجو پیشرفت خودش را می‌بیند و مربی زودتر از همیشه افت را تشخیص می‌دهد.' },
      { key: 'growthPath.faqEyebrow', label: 'برچسب پرسش‌های متداول', type: 'text', default: 'پرسش‌های متداول' },
      { key: 'growthPath.faqTitle', label: 'عنوان پرسش‌های متداول', type: 'text', default: 'سؤال‌هایی دربارهٔ مسیر رشد هنرجو' },
      { key: 'growthPath.faq', label: 'پرسش و پاسخ (هر خط: سؤال | پاسخ)', type: 'list', default: 'مسیر رشد هنرجو چیست؟ | مسیر رشد هنرجو بخشی از سیستم آموزشی خانواده برداشت است که هدف‌ها، عادت‌ها، تمرین‌ها، ارزیابی مهارت‌های بازیگری و بازخورد مربی را برای هر هنرجو در یک پرونده ثبت و قابل پیگیری می‌کند.\nآیا هنرجو می‌تواند پیشرفت خودش را ببیند؟ | بله. هنرجو صفحهٔ «مسیر رشد من» را دارد که درصد پیشرفت کلی، عادت‌های امروز، زنجیرهٔ روزهای پیوسته، تمرین‌های در جریان و تقویم تمرین را نشان می‌دهد.\nبازخورد تمرین‌ها چگونه ثبت می‌شود؟ | هنرجو تمرین را با مهلت مشخص تحویل می‌دهد و مربی آن را تأیید می‌کند یا اصلاح می‌خواهد؛ متن بازخورد در پرونده می‌ماند تا در تمرین بعدی هم دیده شود.\nمهارت‌های بازیگری در چند محور ارزیابی می‌شوند؟ | در ده محور: بازیگری در دوربین، بیان و صدا، حرکت و بدن، حس‌گیری و کنش، حافظهٔ حسی و تمرکز، تحلیل نقش و متن، ایمپرویزیشن، کار تیمی در پلاتو، انضباط کلاسی و تمرین، و پیشرفت کلی.\nآیا یادداشت‌های هنرجو خصوصی می‌ماند؟ | بله. هنرجو خودش انتخاب می‌کند یادداشتش خصوصی بماند یا با مربی به اشتراک گذاشته شود؛ یادداشت‌های مربی هم فقط در پنل مدیریت دیده می‌شود.\nاین مسیر جایگزین کلاس حضوری است؟ | نه. مسیر رشد ابزار پیگیری و بازخورد در کنار آموزش حضوری و تمرین عملی است و جای کلاس و کار جلوی دوربین را نمی‌گیرد.' },
      { key: 'growthPath.studentEyebrow', label: 'برچسب بخش هنرجو', type: 'text', default: 'از نگاه هنرجو' },
      { key: 'growthPath.studentTitle', label: 'عنوان بخش هنرجو', type: 'text', default: 'همان مسیر، از نگاه خودش' },
      { key: 'growthPath.studentText', label: 'توضیح بخش هنرجو', type: 'textarea', default: 'هنرجو صفحهٔ «مسیر رشد من» را دارد: هدف‌های فعال، درصد پیشرفت، عادت‌های امروز و میزان پایبندی، زنجیرهٔ روزهای پیوسته، تمرین‌های در جریان و یک تقویم کامل که همهٔ این‌ها را در قالب روزها نشان می‌دهد. او دقیقاً همان چیزی را می‌بیند که مربی برایش ساخته — نه بیشتر، نه کمتر. در دفترچهٔ یادداشت هم می‌تواند یادداشت‌هایش را خصوصی نگه دارد یا با مربی به اشتراک بگذارد؛ گفت‌وگویی آموزشی که به بازجویی تبدیل نمی‌شود.' },
      { key: 'growthPath.studentQuote', label: 'جملهٔ تأکیدی بخش هنرجو', type: 'text', default: 'قدم‌های کوچک، استمرار بزرگ.' },
      { key: 'growthPath.closingTitle', label: 'عنوان بخش پایانی', type: 'text', default: 'چرا این مهم است' },
      { key: 'growthPath.closingText', label: 'متن بخش پایانی', type: 'textarea', default: 'بیشتر آموزشگاه‌ها می‌دانند هنرجو «چطور» پیشرفت می‌کند؛ کمتر جایی می‌تواند نشان دهد «چقدر» و «کجا» ایستاده. اینجا هر تمرین، هر عادت و هر بازخورد ثبت می‌شود و به یک تصویر روشن تبدیل می‌شود: هنرجو انگیزه می‌گیرد چون پیشرفتش را می‌بیند، مربی زودتر از همیشه کمک می‌رساند چون افت را می‌بیند، و مدیریت آموزشگاه برای اولین بار یک نمای واقعی از کیفیت مسیر آموزشی دارد — نه بر اساس حس، بلکه بر اساس همان چیزی که هر روز اتفاق افتاده.' },
      { key: 'growthPath.cta', label: 'متن دکمهٔ اصلی', type: 'text', default: 'مشاهدهٔ دوره‌ها' },
      { key: 'growthPath.ctaSecondary', label: 'متن دکمهٔ دوم', type: 'text', default: 'ثبت‌نام رایگان' },
    ],
  },
  {
    id: 'resumeRejectSms',
    title: 'پیامک رد عکس یا اتود رزومه',
    fields: [
      { key: 'resumeRejectSms.enabled', label: 'ارسال پیامک رد (برای خاموش‌کردن بنویسید: خاموش)', type: 'text', default: 'روشن' },
      {
        key: 'resumeRejectSms.text',
        label: 'متن پیامک — می‌توانید از {نام}، {نوع} و {دلیل} استفاده کنید',
        type: 'textarea',
        default: '{نام} عزیز،\n{نوع} شما در رزومه بررسی شد و پذیرفته نشد.\nدلیل: {دلیل}\nلطفاً اصلاح کنید و دوباره بارگذاری کنید.\nbardashtt.com/dashboard/resume',
      },
    ],
  },
  {
    id: 'formReminderSms',
    title: 'پیامک یادآوری ثبت‌نام نیمه‌کاره (پرداخت‌نشده)',
    fields: [
      { key: 'formReminderSms.enabled', label: 'ارسال یادآوری خودکار (برای خاموش‌کردن بنویسید: خاموش)', type: 'text', default: 'روشن' },
      { key: 'formReminderSms.delayMinutes', label: 'فاصلهٔ زمانی پس از ثبت‌نام تا ارسال یادآوری (دقیقه)', type: 'text', default: '60' },
      { key: 'formReminderSms.text', label: 'متن پیامک یادآوری — می‌توانید از {نام} {فرم} {مبلغ} {لینک} استفاده کنید', type: 'textarea', default: '{نام} عزیز، ثبت‌نام شما در «{فرم}» نیمه‌کاره ماند و پرداخت انجام نشد.\nمبلغ باقی‌مانده: {مبلغ} تومان\nبرای تکمیل ثبت‌نام کلیک کنید:\n{لینک}\nخانواده برداشت' },
    ],
  },
  {
    id: 'formSms',
    title: 'پیامک تأیید فرم‌های سایت (به پاسخ‌دهنده)',
    fields: [
      { key: 'formSms.enabled', label: 'ارسال پیامک پس از ثبت فرم (برای خاموش‌کردن بنویسید: خاموش)', type: 'text', default: 'روشن' },
      { key: 'formSms.templateId', label: 'شناسهٔ قالب مصوب پیامک ثبت‌نام در پنل SMS.IR (خالی = متن آزاد زیر)', type: 'text', default: '412181' },
      { key: 'formSms.submitted', label: 'متن پیامک پس از ثبت فرم — می‌توانید از {نام} {فرم} استفاده کنید', type: 'textarea', default: '{نام} عزیز، درخواست شما با عنوان {فرم} ثبت شد.\nهمکاران ما برای بررسی با شما تماس می‌گیرند.\nخانواده برداشت' },
      { key: 'formSms.paidTemplateId', label: 'شناسهٔ قالب مصوب پیامک پرداخت (اختیاری؛ خالی = متن آزاد)', type: 'text', default: '' },
      { key: 'formSms.paid', label: 'متن پیامک پس از پرداخت موفق (اگر فرم پرداخت داشته باشد) — {نام} {فرم} {مبلغ} {کدپیگیری}', type: 'textarea', default: '{نام} عزیز، پرداخت شما برای «{فرم}» با موفقیت ثبت شد.\nمبلغ: {مبلغ} تومان\nکد پیگیری: {کدپیگیری}\nخانواده برداشت' },
    ],
  },
  {
    id: 'bookOrderReminderSms',
    title: 'پیامک یادآوری سبد رهاشدهٔ کتاب (Abandoned Checkout)',
    fields: [
      { key: 'bookOrderReminderSms.enabled', label: 'ارسال یادآوری (برای خاموش‌کردن بنویسید: خاموش)', type: 'text', default: 'روشن' },
      { key: 'bookOrderReminderSms.delayMinutes', label: 'فاصلهٔ زمانی تا ارسال یادآوری (دقیقه)', type: 'text', default: '60' },
      { key: 'bookOrderReminderSms.text', label: 'متن پیامک یادآوری — می‌توانید از {نام} {عنوان} {تعداد} {مبلغ} {لینک} استفاده کنید', type: 'textarea', default: '{نام} عزیز، سفارش کتاب {عنوان} شما هنوز تکمیل نشده.\nمبلغ: {مبلغ} تومان\nبرای تکمیل خرید کلیک کنید:\n{لینک}\nخانواده برداشت' },
    ],
  },
  {
    id: 'aboutMedia',
    title: 'دربارهٔ ما — عکس‌های هدر اسلایدی و رسانه‌ها',
    fields: [
      { key: 'about.slides', label: 'عکس‌های پس‌زمینهٔ هدر اسلایدی (افزودن/حذف/جابه‌جایی)', type: 'images', default: '' },
      { key: 'about.slider.title', label: 'متن روی اسلایدشو', type: 'text', default: 'خانواده برداشت · درباره ما' },
      { key: 'about.founder.image', label: 'عکس بنیان‌گذار', type: 'image', default: '/founder-yaser.jpg' },
      { key: 'about.edu1.image', label: 'گواهی تحصیلی ۱', type: 'image', default: '/edu-avicenna.jpg' },
      { key: 'about.edu2.image', label: 'گواهی تحصیلی ۲', type: 'image', default: '/edu-oxford.jpg' },
    ],
  },
  {
    id: 'community',
    title: 'برداشتگرام',
    fields: [
      { key: 'community.tag', label: 'برچسب بالای عنوان', type: 'text', default: 'خانواده برداشت' },
      { key: 'community.title', label: 'عنوان صفحه', type: 'text', default: 'برداشتگرام' },
      {
        key: 'community.subtitle',
        label: 'زیرعنوان صفحه',
        type: 'text',
        default: 'کارها، تمرین‌ها و پشت‌صحنه‌های هنرجویان و فیلم‌سازان خانواده برداشت',
      },
      {
        key: 'community.intro',
        label: 'متن معرفی بالای فید (خالی = نمایش داده نشود)',
        type: 'textarea',
        default:
          'اینجا جای دیده‌شدن است. هنرجویان و فیلم‌سازان خانواده برداشت کارهایشان را منتشر می‌کنند و بقیه می‌بینند، می‌پسندند و نظر می‌دهند. تماشا برای همه آزاد است؛ برای انتشار باید عضو خانواده برداشت باشید.',
      },
      {
        key: 'community.rules',
        label: 'قانون‌های این فضا — هر خط یک مورد (خالی = نمایش داده نشود)',
        type: 'list',
        default: [
          'پست و استوری پس از انتشار فوراً نمایش داده می‌شوند؛ مدیریت در صورت گزارش یا تخلف می‌تواند آن‌ها را حذف کند.',
          'محتوای منتشرشده باید مرتبط با بازیگری، سینما و فعالیت‌های آموزشی باشد.',
          'انتشار عکس دیگران بدون اجازهٔ خودشان مجاز نیست.',
          'توهین، تبلیغات و محتوای خلاف قوانین کشور حذف می‌شود و حساب کاربر محدود خواهد شد.',
          'با دکمهٔ «گزارش» می‌توانید هر مطلب یا نظری را به مدیریت اطلاع دهید.',
        ].join('\n'),
      },
    ],
  },
  {
    id: 'navMenu',
    title: 'منوی بالای سایت',
    fields: [
      {
        key: 'nav.menu',
        label:
          'آیتم‌های منو — هر خط یک آیتم به شکل «نام | نشانی». خطی که نشانی ندارد یک منوی کشویی می‌سازد و خط‌های بعدی که با «-» شروع شوند زیرمجموعهٔ آن هستند. برای خط جداکننده داخل کشویی بنویسید «- ---». ترتیب خط‌ها همان ترتیب نمایش است.',
        type: 'list',
        default: [
          'خانه | /',
          'درباره ما | /about',
          'دوره‌های جامع',
          '- دوره جامع حضوری | /courses',
          '- دوره جامع غیر حضوری | /online-learning',
          'بازیگران | /actors',
          'برداشت من',
          '- برداشتگرام | /community',
          '- حساب کاربری | /dashboard',
          '- استعلام گواهینامه | /verify',
          'آثار',
          '- گالری دوره‌ها | /gallery',
          '- ---',
          '- خروجی خانواده برداشت | /works/output',
          '- ---',
          '- تولیدات تبلیغاتی | /works/advertising',
          '- ---',
          '- پشتوانه علمی و هنری | /works/resume',
          'برداشت سینمای پارس | /cinema-pars',
          'اخبار | /news',
          'مجله برداشت | /blog',
          'مسئولیت اجتماعی | /social-responsibility',
        ].join('\n'),
      },
      { key: 'nav.support.button', label: 'نام دکمهٔ پشتیبانی در نوار بالا', type: 'text', default: 'پشتیبانی' },
      { key: 'nav.support.faq', label: 'گزینهٔ سؤالات متداول در کشویی پشتیبانی', type: 'text', default: 'سؤالات متداول' },
      { key: 'nav.support.chat', label: 'گزینهٔ گفت‌وگوی زنده', type: 'text', default: 'پشتیبانی آنلاین' },
      { key: 'nav.support.chatHint', label: 'زیرنویس گزینهٔ گفت‌وگوی زنده', type: 'text', default: 'گفت‌وگوی زنده با تیم ما' },
      { key: 'nav.support.callLabel', label: 'عنوان گزینهٔ تماس', type: 'text', default: 'تماس با ما' },
      { key: 'nav.support.phoneText', label: 'شمارهٔ نمایشی تماس', type: 'text', default: '021-91090934' },
      { key: 'nav.support.phoneHref', label: 'شمارهٔ تماس برای دکمهٔ شماره‌گیری (فقط رقم)', type: 'text', default: '02191090934' },
      { key: 'nav.cafe.label', label: 'دکمهٔ شناور کنار پشتیبانی — متن', type: 'text', default: 'کافه کتاب برداشت' },
      { key: 'nav.cafe.href', label: 'دکمهٔ شناور کنار پشتیبانی — نشانی (خالی = پنهان)', type: 'text', default: '/cafe' },
      { key: 'nav.btn.login', label: 'دکمهٔ ورود', type: 'text', default: 'حساب کاربری' },
      { key: 'nav.btn.application', label: 'دکمهٔ اپلیکیشن', type: 'text', default: 'اپلیکیشن' },
      { key: 'nav.btn.dashboard', label: 'دکمهٔ داشبورد (کاربر واردشده)', type: 'text', default: 'داشبورد' },
      { key: 'nav.btn.logout', label: 'دکمهٔ خروج', type: 'text', default: 'خروج' },
      { key: 'nav.drawer.title', label: 'عنوان منوی موبایل', type: 'text', default: 'منوی سایت' },
      { key: 'nav.drawer.subtitle', label: 'زیرعنوان منوی موبایل', type: 'text', default: 'خانواده برداشت' },
    ],
  },
  {
    id: 'footer',
    title: 'فوتر (پایین همهٔ صفحات)',
    fields: [
      { key: 'footer.copyright', label: 'متن کپی‌رایت', type: 'text', default: '© ۱۴۰۵ خانواده برداشت — تمامی حقوق محفوظ است' },
      { key: 'footer.instagram', label: 'نشانی اینستاگرام (خالی = پنهان شود)', type: 'text', default: 'https://instagram.com/bardashtt' },
      { key: 'footer.bale', label: 'نشانی بله (خالی = پنهان شود)', type: 'text', default: 'https://ble.ir/bardasht_family' },
      { key: 'footer.phone', label: 'شمارهٔ تماس فوتر، فقط رقم (خالی = پنهان شود)', type: 'text', default: '02191090934' },
      { key: 'footer.enamad.id', label: 'شناسهٔ نماد اعتماد الکترونیکی (خالی = نماد نمایش داده نشود)', type: 'text', default: '6904582' },
      { key: 'footer.enamad.code', label: 'کد نماد اعتماد الکترونیکی', type: 'text', default: 'jrlGjZiXKgnOIz1eCEqYDxlgu851c6iO' },
    ],
  },
  {
    id: 'cinemaPars',
    title: 'برداشت سینمای پارس (/cinema-pars)',
    fields: [
      { key: 'cp.hero.image', label: 'هدر — تصویر تمام‌عرض', type: 'image', default: '/cinema-pars/cp-hero.webp' },
      { key: 'cp.hero.eyebrow', label: 'هدر — برچسب بالای عنوان', type: 'text', default: 'مجموعهٔ سینمایی' },
      { key: 'cp.hero.title', label: 'هدر — عنوان اصلی', type: 'text', default: 'برداشت سینمای پارس' },
      { key: 'cp.hero.slogan', label: 'هدر — شعار', type: 'text', default: 'تصویر، روایت، اندیشه' },
      { key: 'cp.hero.text', label: 'هدر — توضیح کوتاه', type: 'textarea', default: 'از ایده تا پخش: تولید فیلم، تیزر تبلیغاتی و موزیک‌ویدیو با استاندارد سینمایی، در کنار مشاورهٔ حقوقی، ارزیابی فیلم‌نامه و استراتژی رسانه.' },
      { key: 'cp.hero.ctaPrimary', label: 'هدر — دکمهٔ اول', type: 'text', default: 'آشنایی با مجموعه' },
      { key: 'cp.hero.ctaSecondary', label: 'هدر — دکمهٔ دوم', type: 'text', default: 'درخواست همکاری' },
      { key: 'cp.logo', label: 'لوگوی صفحه (نوار بالا و فوتر)', type: 'image', default: '/cinema-pars/cp-logo.webp' },
      { key: 'cp.brand.sub', label: 'نوار بالا — زیرنویس لاتین کنار نام', type: 'text', default: 'Cinema Pars' },

      { key: 'cp.about.kicker', label: 'دربارهٔ مجموعه — برچسب', type: 'text', default: 'معرفی' },
      { key: 'cp.about.heading', label: 'دربارهٔ مجموعه — عنوان', type: 'text', default: 'دربارهٔ برداشت سینمای پارس' },
      { key: 'cp.about.p1', label: 'دربارهٔ مجموعه — پاراگراف ۱', type: 'textarea', default: 'برداشت سینمای پارس با تمرکز بر طراحی، مشاوره و تولید خدمات فرهنگی، هنری و رسانه‌ای، در مسیر توسعهٔ ایده‌های خلاقانه و تبدیل آن‌ها به محصولات حرفه‌ای فعالیت می‌کند.' },
      { key: 'cp.about.p2', label: 'دربارهٔ مجموعه — پاراگراف ۲', type: 'textarea', default: 'این مجموعه با رویکردی مبتنی بر شناخت سینما، روایت تصویری و استانداردهای تولید، زمینهٔ همکاری با هنرمندان، متخصصان و فعالان حوزهٔ فرهنگ و رسانه را فراهم می‌کند.' },
      { key: 'cp.about.image', label: 'دربارهٔ مجموعه — تصویر (خالی = پنهان)', type: 'image', default: '/cinema-pars/cp-workshop.webp' },
      { key: 'cp.about.imageAlt', label: 'دربارهٔ مجموعه — توضیح تصویر', type: 'text', default: 'تمرین و آماده‌سازی گروهی در فضای تولید' },
      { key: 'cp.about.imageCaption', label: 'دربارهٔ مجموعه — زیرنویس تصویر', type: 'text', default: 'آماده‌سازی و تمرین گروهی، پیش از ورود به مرحلهٔ تولید' },

      { key: 'cp.services.kicker', label: 'حوزه‌های فعالیت — برچسب', type: 'text', default: 'خدمات' },
      { key: 'cp.services.heading', label: 'حوزه‌های فعالیت — عنوان', type: 'text', default: 'حوزه‌های فعالیت' },
      { key: 'cp.services.text', label: 'حوزه‌های فعالیت — توضیح زیر عنوان', type: 'textarea', default: 'چرخهٔ کامل تولید تصویر و استراتژی رسانه‌ای، با استاندارد سینمایی و اشراف بر فضای حقوقی و بازار رسانه.' },
      { key: 'cp.services.group1', label: 'دستهٔ ۱ — عنوان', type: 'text', default: 'تولید و مدیا' },
      { key: 'cp.services.group2', label: 'دستهٔ ۲ — عنوان', type: 'text', default: 'مشاوره و رسانه' },
      // هر خدمت: عنوان، یک جملهٔ کوتاه، و بندهای ریز (هر بند در یک خط).
      { key: 'cp.service1.image', label: 'خدمت 1 — تصویر کارت', type: 'image', default: '/cinema-pars/services/cinema-pars-service-film-production.webp' },
      { key: 'cp.service1.imageAlt', label: 'خدمت 1 — توضیح تصویر برای گوگل و صفحه‌خوان', type: 'text', default: 'نوار فیلم سینمایی با قاب‌های تصویر، نشانهٔ تولید فیلم و سریال در برداشت سینمای پارس' },
      { key: 'cp.service1.title', label: 'خدمت ۱ — عنوان', type: 'text', default: 'تولید فیلم و سریال' },
      { key: 'cp.service1.body', label: 'خدمت ۱ — خلاصه', type: 'text', default: 'داستان شما، با استاندارد سینمایی روی پرده و پلتفرم‌ها.' },
      { key: 'cp.service1.items', label: 'خدمت ۱ — بندها (هر خط یک بند)', type: 'list', default: 'اخذ پروانه‌های ساخت و نمایش از وزارت ارشاد و ساترا\nبازنویسی فیلم‌نامه، برآورد دقیق بودجه، انتخاب بازیگر و عوامل فنی\nمدیریت صحنه، تصویربرداری سینمایی با تجهیزات مدرن و کارگردانی حرفه‌ای\nتدوین، اصلاح رنگ و نور، صداسازی و موسیقی متن اختصاصی\nبازاریابی، ارسال به جشنواره‌ها و توزیع در پلتفرم‌های آنلاین و سالن‌های سینما' },
      { key: 'cp.service2.image', label: 'خدمت 2 — تصویر کارت', type: 'image', default: '/cinema-pars/services/cinema-pars-service-commercial.webp' },
      { key: 'cp.service2.imageAlt', label: 'خدمت 2 — توضیح تصویر برای گوگل و صفحه‌خوان', type: 'text', default: 'آنتن پخش با امواج، نشانهٔ تولید تیزر و ویدیوی تبلیغاتی' },
      { key: 'cp.service2.title', label: 'خدمت ۲ — عنوان', type: 'text', default: 'تیزر و ویدیوی تبلیغاتی' },
      { key: 'cp.service2.body', label: 'خدمت ۲ — خلاصه', type: 'text', default: 'تبدیل هویت برند شما به روایتی تصویری و اثربخش.' },
      { key: 'cp.service2.items', label: 'خدمت ۲ — بندها (هر خط یک بند)', type: 'list', default: 'تیزرهای پخش سراسری، منطبق بر استانداردهای پخش صداوسیما و نمایش خانگی\nتیزر داستانی، رئال و موشن‌گرافیک برای یوتیوب، اینستاگرام و آپارات\nفیلم مستند و صنعتی، برای نمایش فرایند تولید و ارزش‌های سازمان' },
      { key: 'cp.service3.image', label: 'خدمت 3 — تصویر کارت', type: 'image', default: '/cinema-pars/services/cinema-pars-service-music-video.webp' },
      { key: 'cp.service3.imageAlt', label: 'خدمت 3 — توضیح تصویر برای گوگل و صفحه‌خوان', type: 'text', default: 'موج صوتی متقارن، نشانهٔ تولید موزیک‌ویدیو' },
      { key: 'cp.service3.title', label: 'خدمت ۳ — عنوان', type: 'text', default: 'موزیک‌ویدیو' },
      { key: 'cp.service3.body', label: 'خدمت ۳ — خلاصه', type: 'text', default: 'تصویرسازی حرفه‌ای برای شنیده‌شدن بهتر موسیقی شما.' },
      { key: 'cp.service3.items', label: 'خدمت ۳ — بندها (هر خط یک بند)', type: 'list', default: 'سناریونویسی خلاق، هماهنگ با فضای ریتمیک و ترانه\nمدیریت تصویربرداری، جلوه‌های ویژهٔ بصری و تدوین ریتمیک\nدریافت پروانهٔ قانونی تولید و انتشار اثر\nتدوین استراتژی انتشار در شبکه‌های اجتماعی و پلتفرم‌های تخصصی موسیقی' },
      { key: 'cp.service4.image', label: 'خدمت 4 — تصویر کارت', type: 'image', default: '/cinema-pars/services/cinema-pars-service-legal-licensing.webp' },
      { key: 'cp.service4.imageAlt', label: 'خدمت 4 — توضیح تصویر برای گوگل و صفحه‌خوان', type: 'text', default: 'ترازوی عدالت، نشانهٔ مشاورهٔ حقوقی و اخذ مجوز' },
      { key: 'cp.service4.title', label: 'خدمت ۴ — عنوان', type: 'text', default: 'مشاورهٔ حقوقی و اخذ مجوز' },
      { key: 'cp.service4.body', label: 'خدمت ۴ — خلاصه', type: 'text', default: 'مسیر اداری و حقوقی پروژه، روشن و بدون ابهام.' },
      { key: 'cp.service4.items', label: 'خدمت ۴ — بندها (هر خط یک بند)', type: 'list', default: 'پیگیری پرونده در ارشاد، صداوسیما و اصناف سینمایی\nتنظیم قرارداد عوامل، بازیگران، جذب سرمایه‌گذار و پخش اثر' },
      { key: 'cp.service5.image', label: 'خدمت 5 — تصویر کارت', type: 'image', default: '/cinema-pars/services/cinema-pars-service-script-assessment.webp' },
      { key: 'cp.service5.imageAlt', label: 'خدمت 5 — توضیح تصویر برای گوگل و صفحه‌خوان', type: 'text', default: 'صفحهٔ فیلم‌نامه با خطوط متن، نشانهٔ ارزیابی فیلم‌نامه' },
      { key: 'cp.service5.title', label: 'خدمت ۵ — عنوان', type: 'text', default: 'ارزیابی فیلم‌نامه و استراتژی محتوا' },
      { key: 'cp.service5.body', label: 'خدمت ۵ — خلاصه', type: 'text', default: 'پیش از آن‌که هزینهٔ تولید شروع شود، متن را بسنجیم.' },
      { key: 'cp.service5.items', label: 'خدمت ۵ — بندها (هر خط یک بند)', type: 'list', default: 'تحلیل نقاط قوت و ضعف فیلم‌نامه، پیش از فاز پرهزینهٔ تولید\nتدوین خط روایی اختصاصی برای کمپین‌های تصویری برندها و سازمان‌ها' },
      { key: 'cp.service6.image', label: 'خدمت 6 — تصویر کارت', type: 'image', default: '/cinema-pars/services/cinema-pars-service-budgeting.webp' },
      { key: 'cp.service6.imageAlt', label: 'خدمت 6 — توضیح تصویر برای گوگل و صفحه‌خوان', type: 'text', default: 'نمودار ستونی صعودی با خط روند، نشانهٔ امکان‌سنجی و بودجه‌بندی' },
      { key: 'cp.service6.title', label: 'خدمت ۶ — عنوان', type: 'text', default: 'امکان‌سنجی اقتصادی و بودجه‌بندی' },
      { key: 'cp.service6.body', label: 'خدمت ۶ — خلاصه', type: 'text', default: 'عدد و رقم، پیش از دوربین.' },
      { key: 'cp.service6.items', label: 'خدمت ۶ — بندها (هر خط یک بند)', type: 'list', default: 'تدوین طرح توجیهی اقتصادی برای جذب سرمایه‌گذار بخش خصوصی و دولتی\nمدیریت هزینه در پروژه‌های پرلوکیشن و برآورد بازگشت سرمایه از مسیرهای مختلف اکران' },
      { key: 'cp.service7.image', label: 'خدمت 7 — تصویر کارت', type: 'image', default: '/cinema-pars/services/cinema-pars-service-public-relations.webp' },
      { key: 'cp.service7.imageAlt', label: 'خدمت 7 — توضیح تصویر برای گوگل و صفحه‌خوان', type: 'text', default: 'مگافون با امواج انتشار، نشانهٔ روابط عمومی و مدیریت تصویر رسانه‌ای' },
      { key: 'cp.service7.title', label: 'خدمت ۷ — عنوان', type: 'text', default: 'روابط عمومی و مدیریت تصویر رسانه‌ای' },
      { key: 'cp.service7.body', label: 'خدمت ۷ — خلاصه', type: 'text', default: 'آنچه پس از انتشار ساخته می‌شود: اعتبار.' },
      { key: 'cp.service7.items', label: 'خدمت ۷ — بندها (هر خط یک بند)', type: 'list', default: 'برنامه‌ریزی کمپین ۳۶۰ درجه، پوشش خبری در خبرگزاری‌های رسمی و نشست خبری\nتدوین استراتژی تصویر عمومی برای پروژه‌ها و هنرمندان' },

      { key: 'cp.work.kicker', label: 'پشتوانه و نمونه کار — برچسب', type: 'text', default: 'سابقه' },
      { key: 'cp.work.heading', label: 'پشتوانه و نمونه کار — عنوان', type: 'text', default: 'پشتوانه و نمونه کار' },
      { key: 'cp.work.resumeTitle', label: 'کارت پشتوانه — عنوان', type: 'text', default: 'پشتوانهٔ علمی و هنری' },
      { key: 'cp.work.resumeText', label: 'کارت پشتوانه — متن', type: 'textarea', default: 'دربارهٔ مجموعه، سابقهٔ آموزشی و مسیری که تا امروز طی شده است.' },
      { key: 'cp.work.resumeCta', label: 'کارت پشتوانه — متن دکمه', type: 'text', default: 'دربارهٔ ما' },
      { key: 'cp.work.resumeUrl', label: 'کارت پشتوانه — لینک', type: 'text', default: '/about' },
      { key: 'cp.work.portfolioTitle', label: 'کارت نمونه کارها — عنوان', type: 'text', default: 'نمونه کارها' },
      { key: 'cp.work.portfolioText', label: 'کارت نمونه کارها — متن', type: 'textarea', default: 'فیلم‌ها، سریال‌ها و جوایز جشنواره‌های مجموعه.' },
      { key: 'cp.work.portfolioCta', label: 'کارت نمونه کارها — متن دکمه', type: 'text', default: 'دیدن نمونه کارها' },
      { key: 'cp.work.portfolioUrl', label: 'کارت نمونه کارها — لینک', type: 'text', default: '/works/resume' },
      { key: 'cp.work.adsTitle', label: 'کارت نمونه کار — عنوان', type: 'text', default: 'نمونه کار تبلیغاتی' },
      { key: 'cp.work.adsText', label: 'کارت نمونه کار — متن', type: 'textarea', default: 'تیزرها و تولیدات تبلیغاتی انجام‌شده برای برندها و سازمان‌ها.' },
      { key: 'cp.work.adsCta', label: 'کارت نمونه کار — متن دکمه', type: 'text', default: 'دیدن نمونه‌ها' },
      { key: 'cp.work.adsUrl', label: 'کارت نمونه کار — لینک', type: 'text', default: '/works/advertising' },

      { key: 'cp.projects.kicker', label: 'پروژه‌ها — برچسب', type: 'text', default: 'تولیدات' },
      { key: 'cp.projects.heading', label: 'پروژه‌ها — عنوان', type: 'text', default: 'پروژه‌های سینمایی' },
      { key: 'cp.projects.image', label: 'پروژه — تصویر (خالی = پنهان)', type: 'image', default: '/cinema-pars/cp-workshop.webp' },
      { key: 'cp.projects.imageAlt', label: 'پروژه — توضیح تصویر', type: 'text', default: 'تمرین گروهی، پیش از تولید فیلم خانه خاکی' },
      { key: 'cp.projects.tag', label: 'پروژه — برچسب بالای عنوان', type: 'text', default: 'پروژهٔ شاخص' },
      { key: 'cp.projects.title', label: 'پروژه — عنوان', type: 'text', default: 'فیلم سینمایی خانه خاکی' },
      { key: 'cp.projects.registerLabel', label: 'پروژه — برچسب شمارهٔ ثبت', type: 'text', default: 'شمارهٔ ثبت در خانهٔ سینما' },
      { key: 'cp.projects.registerValue', label: 'پروژه — شمارهٔ ثبت', type: 'text', default: '۶۷۳۵۰' },
      { key: 'cp.projects.statusLabel', label: 'پروژه — برچسب وضعیت', type: 'text', default: 'وضعیت' },
      { key: 'cp.projects.statusValue', label: 'پروژه — وضعیت', type: 'text', default: 'در مرحلهٔ توسعه و آماده‌سازی تولید' },

      { key: 'cp.management.kicker', label: 'مدیریت — برچسب', type: 'text', default: 'مدیریت' },
      { key: 'cp.management.heading', label: 'مدیریت — عنوان', type: 'text', default: 'مدیر مجموعه' },
      { key: 'cp.management.name', label: 'مدیریت — نام', type: 'text', default: 'یاسر نظری' },
      { key: 'cp.management.role', label: 'مدیریت — سمت', type: 'text', default: 'مدیر مجموعه' },
      { key: 'cp.management.text', label: 'مدیریت — توضیح', type: 'textarea', default: 'هدایت مجموعه بر پایهٔ شناخت سینما، روایت تصویری و استانداردهای حرفه‌ای تولید انجام می‌شود.' },

      { key: 'cp.legal.kicker', label: 'اطلاعات حقوقی — برچسب', type: 'text', default: 'حقوقی' },
      { key: 'cp.legal.heading', label: 'اطلاعات حقوقی — عنوان', type: 'text', default: 'اطلاعات ثبتی و حقوقی' },
      { key: 'cp.legal.name', label: 'اطلاعات حقوقی — نام مجموعه', type: 'text', default: 'برداشت سینمای پارس' },
      { key: 'cp.legal.nationalId', label: 'اطلاعات حقوقی — شماره ثبت', type: 'text', default: '۱۴۰۱۵۹۰۹۳۹۶' },
      { key: 'cp.legal.subject', label: 'اطلاعات حقوقی — موضوع فعالیت', type: 'textarea', default: 'طراحی، مشاوره و تولید خدمات فرهنگی، هنری و رسانه‌ای' },

      { key: 'cp.collaborate.kicker', label: 'همکاری — برچسب', type: 'text', default: 'همکاری' },
      { key: 'cp.collaborate.heading', label: 'همکاری — عنوان', type: 'text', default: 'برای همکاری آماده‌ایم' },
      { key: 'cp.collaborate.text', label: 'همکاری — توضیح', type: 'textarea', default: 'از همکاری با هنرمندان، فیلم‌سازان، تهیه‌کنندگان و فعالان حوزهٔ فرهنگ و رسانه استقبال می‌کنیم.' },
      { key: 'cp.collaborate.image', label: 'همکاری — تصویر کنار فرم (خالی = پنهان)', type: 'image', default: '/cinema-pars/cp-about.webp' },
      { key: 'cp.collaborate.imageAlt', label: 'همکاری — توضیح تصویر', type: 'text', default: 'فضای تولید و اجرای برنامه در مجموعه' },

      { key: 'cp.form.name', label: 'فرم — برچسب نام', type: 'text', default: 'نام و نام خانوادگی' },
      { key: 'cp.form.phone', label: 'فرم — برچسب شمارهٔ تماس', type: 'text', default: 'شمارهٔ تماس' },
      { key: 'cp.form.email', label: 'فرم — برچسب ایمیل', type: 'text', default: 'ایمیل' },
      { key: 'cp.form.emailOptional', label: 'فرم — نشانهٔ اختیاری بودن ایمیل', type: 'text', default: 'اختیاری' },
      { key: 'cp.form.subject', label: 'فرم — برچسب موضوع', type: 'text', default: 'موضوع همکاری' },
      { key: 'cp.form.message', label: 'فرم — برچسب شرح درخواست', type: 'text', default: 'شرح درخواست' },
      { key: 'cp.form.placeholder', label: 'فرم — راهنمای شرح درخواست', type: 'text', default: 'دربارهٔ پروژه، همکاری یا خدمات مورد نظرتان بنویسید…' },
      { key: 'cp.form.subjects', label: 'فرم — گزینه‌های موضوع (هر خط یک گزینه)', type: 'list', default: 'تولید فیلم و سریال\nتیزر و ویدیوی تبلیغاتی\nموزیک‌ویدیو\nمشاورهٔ حقوقی و اخذ مجوز\nارزیابی فیلم‌نامه و استراتژی محتوا\nامکان‌سنجی و بودجه‌بندی\nروابط عمومی و مدیریت تصویر\nسایر' },
      { key: 'cp.form.submit', label: 'فرم — متن دکمهٔ ارسال', type: 'text', default: 'ارسال درخواست' },
      { key: 'cp.form.sending', label: 'فرم — متن هنگام ارسال', type: 'text', default: 'در حال ارسال…' },
      { key: 'cp.form.note', label: 'فرم — یادداشت زیر دکمه', type: 'text', default: 'اطلاعات شما فقط برای بررسی همین درخواست استفاده می‌شود.' },
      { key: 'cp.form.successTitle', label: 'فرم — عنوان پیام موفقیت', type: 'text', default: 'درخواست شما ثبت شد' },
      { key: 'cp.form.successText', label: 'فرم — متن پیام موفقیت', type: 'textarea', default: 'درخواست همکاری شما در صندوق پیام مدیریت ثبت شد و تیم ما برای بررسی با شما تماس می‌گیرد.' },
      { key: 'cp.form.smsEnabled', label: 'فرم — پیامک تأیید به متقاضی (برای خاموش‌کردن بنویسید: خاموش)', type: 'text', default: 'روشن' },
      { key: 'cp.form.smsText', label: 'فرم — متن پیامک تأیید — می‌توانید از {نام} {موضوع} استفاده کنید', type: 'textarea', default: '{نام} عزیز، درخواست همکاری شما با موضوع «{موضوع}» ثبت شد.\nتیم برداشت سینمای پارس برای بررسی با شما تماس می‌گیرد.\nwww.bardashtt.com/cinema-pars' },
      { key: 'cp.form.successAgain', label: 'فرم — دکمهٔ ارسال درخواست دیگر', type: 'text', default: 'ارسال درخواست دیگر' },

      { key: 'cp.contact.kicker', label: 'تماس — برچسب', type: 'text', default: 'ارتباط' },
      { key: 'cp.contact.heading', label: 'تماس — عنوان', type: 'text', default: 'تماس با ما' },
      { key: 'cp.contact.phoneLabel', label: 'تماس — برچسب تلفن', type: 'text', default: 'تلفن' },
      { key: 'cp.contact.instagramLabel', label: 'تماس — برچسب اینستاگرام', type: 'text', default: 'اینستاگرام' },

      { key: 'cp.footer.text', label: 'فوتر صفحه — توضیح کوتاه', type: 'textarea', default: 'مجموعه‌ای فعال در زمینه طراحی، مشاوره و تولید خدمات فرهنگی، هنری و رسانه‌ای' },
      { key: 'cp.footer.copyright', label: 'فوتر صفحه — متن کپی‌رایت', type: 'text', default: '© برداشت سینمای پارس — تمامی حقوق محفوظ است.' },
    ],
  },
  ...FORM_GROUPS,
  ...SEO_GROUPS,
];

// نگاشت key → فیلد (برای اعتبارسنجی و مقدار پیش‌فرض)
const FIELD_BY_KEY = new Map();
for (const g of CONTENT_GROUPS) for (const f of g.fields) FIELD_BY_KEY.set(f.key, f);

export function isKnownKey(key) {
  return FIELD_BY_KEY.has(key);
}

export function defaultFor(key) {
  return FIELD_BY_KEY.get(key)?.default ?? '';
}

// تبدیل مقدار فیلدِ فهرستی (چند خطی) به آرایه‌ای از موردها، با حذف خط‌های خالی.
export function splitLines(value) {
  return String(value ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

// بارگذاری همهٔ متن‌ها از دیتابیس و برگرداندن تابع t(key) با fallback به پیش‌فرض.
// با cache()ِ ری‌اکت در طول یک درخواست فقط یک‌بار از دیتابیس خوانده می‌شود؛ چون سایدبارِ پنل
// هم متن لازم دارد، بدون این کار هر صفحهٔ پنل دو بار کل جدول را می‌خواند.
export const loadContent = cache(async function loadContent() {
  // اگر دیتابیس گیر کند، صفحه نباید معطل بماند؛ بعد از این مهلت متن‌های
  // پیش‌فرض نمایش داده می‌شوند و سایت باز می‌ماند.
  const rows = await withTimeout(() => prisma.siteContent.findMany(), 3000, []);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return function t(key) {
    if (map.has(key)) return map.get(key);
    return defaultFor(key);
  };
});
