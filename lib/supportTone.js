import { normalize, tokens } from './siteIndex';
import { tidy } from './persianText';

// تحلیل نیت بازدیدکننده و ساخت پاسخ با لحن انسانی و هدایتگر.
//
// هدف این ماژول سه چیز است که پاسخ خام از متن سایت ندارد:
// ۱) فهمیدن اینکه کاربر «چه می‌خواهد»، نه فقط «چه نوشته». کسی که می‌پرسد
//    «کلاس کجا برگزار می‌شود؟» در حال جمع‌آوری اطلاعات برای تصمیم است، نه
//    دنبال یک آدرس خشک.
// ۲) لحن. پاسخ باید شبیه یک همکار مهربان باشد که تلفن را جواب داده، نه
//    برگه‌ای که از سایت کپی شده.
// ۳) هدایت. هر پاسخ یک قدم بعدی روشن دارد که کاربر را به ثبت‌نام نزدیک می‌کند،
//    بی‌آنکه فشار بگذارد.
//
// اصل: این ماژول هیچ واقعیت تازه‌ای نمی‌سازد. فقط متن سایت را می‌چیند، لحن
// می‌دهد و قدم بعدی را پیشنهاد می‌کند.

// ── مسیرهای واقعی سایت ───────────────────────────────────────────────
// هر لینکی که به کاربر داده می‌شود باید در این فهرست باشد؛ وگرنه کاربر به
// صفحهٔ ۴۰۴ می‌رسد. فهرست از نقشهٔ سایت گرفته شده.
export const VALID_PATHS = new Set([
  '/', '/about', '/actors', '/audition', '/blog', '/courses', '/faq',
  '/register', '/verify', '/gallery', '/news', '/projects', '/community',
  '/certificate', '/cinema-pars', '/cafe', '/insurance', '/online-learning',
  '/social-responsibility', '/khane-bardasht', '/yaser-nazari',
  '/metod-panj-soal', '/ketab-panj-soal', '/growth-path', '/works/output',
  '/works/advertising', '/works/resume', '/profile', '/auth',
  // بازی تعاملی. بدون این، هر لینکی که پاسخ‌گو به بازی می‌داد در
  // absoluteUrl() حذف می‌شد و کاربر به بازی نمی‌رسید.
  '/play',
]);

export const SITE = 'https://www.bardashtt.com';

export function safePath(path) {
  const clean = String(path || '').split('?')[0].split('#')[0].trim();
  if (!clean) return null;
  // مسیرهای داینامیک مجله و اخبار معتبرند.
  if (/^\/(blog|news)\/[^/]+$/.test(clean)) return clean;
  return VALID_PATHS.has(clean) ? clean : null;
}

export function absoluteUrl(path) {
  const safe = safePath(path);
  return safe ? `${SITE}${safe}` : null;
}

// ── تحلیل نیت ───────────────────────────────────────────────────────
// هر نیت یک وزن دارد؛ اگر چند نشانه دیده شود، قوی‌ترین برنده است.
const INTENT_RULES = [
  {
    key: 'ready',
    // کسی که می‌گوید «می‌خواهم ثبت‌نام کنم» فقط راه می‌خواهد.
    words: ['ثبت نام کنم', 'ثبتنام کنم', 'میخوام ثبت', 'میخواهم ثبت', 'چطور ثبت', 'ثبت نام چطور', 'نام نویسی', 'عضو بشم', 'عضو شوم', 'شروع کنم', 'شروع کن'],
    weight: 3,
    next: 'register',
  },
  {
    key: 'price',
    words: ['هزینه', 'قیمت', 'شهریه', 'پول', 'پرداخت', 'رایگان', 'مجانی', 'چقدر'],
    weight: 2,
    next: 'register',
  },
  {
    key: 'where',
    words: ['کجا', 'شعبه', 'ادرس', 'آدرس', 'نشانی', 'شهر', 'تهران', 'ساری', 'مازندران'],
    weight: 2,
    next: 'register',
  },
  {
    key: 'when',
    words: ['کی شروع', 'چه زمانی', 'زمان', 'تاریخ', 'ظرفیت', 'دوره بعدی', 'کلاس بعدی'],
    weight: 2,
    next: 'register',
  },
  {
    key: 'age',
    words: ['سن', 'ساله', 'نوجوان', 'کودک', 'بزرگسال', 'جوان', 'رده سنی'],
    weight: 2,
    next: 'register',
  },
  {
    key: 'experience',
    words: ['سابقه', 'تجربه', 'پیش نیاز', 'مدرک لازم', 'بلد نیستم', 'تازه کار', 'مبتدی'],
    weight: 2,
    next: 'register',
  },
  {
    key: 'audition',
    words: ['تست', 'ادیشن', 'آدیشن', 'پذیرش', 'ورودی', 'انتخاب'],
    weight: 2,
    next: 'audition',
  },
  {
    key: 'certificate',
    words: ['گواهی', 'مدرک', 'استعلام', 'اصالت'],
    weight: 2,
    next: 'verify',
  },
  {
    key: 'online',
    words: ['انلاین', 'غیرحضوری', 'مجازی', 'اینترنتی', 'از خانه'],
    weight: 2,
    next: 'online',
  },
  {
    key: 'acting_tips',
    words: ['چطور بازیگر', 'بازیگر بشم', 'بازیگری یاد', 'تمرین', 'بیان', 'بدن', 'نقش', 'متن'],
    weight: 1,
    next: 'blog',
  },
  {
    key: 'contact',
    words: ['تماس', 'تلفن', 'شماره', 'پشتیبانی', 'ارتباط'],
    weight: 2,
    next: 'register',
  },
  {
    key: 'complaint',
    words: ['شکایت', 'ناراضی', 'مشکل', 'خراب', 'کار نمیکنه', 'پاسخ نداد', 'پیگیری'],
    weight: 3,
    next: null,
  },
  {
    key: 'thanks',
    words: ['ممنون', 'مرسی', 'دستت درد نکنه', 'لطف کردی', 'عالی بود', 'خوب بود'],
    weight: 3,
    next: null,
  },
];

// پیشنهاد قدم بعدی برای هر نیت. متن‌ها عمداً کوتاه و بدون فشار نوشته شده‌اند.
const NEXT_STEP = {
  register: {
    label: 'ثبت‌نام رایگان',
    path: '/register',
    line: 'ثبت‌نام رایگان',
  },
  audition: {
    label: 'ثبت درخواست تست بازیگری',
    path: '/audition',
    line: 'درخواست تست بازیگری',
  },
  online: {
    label: 'دوره‌های غیرحضوری',
    path: '/online-learning',
    line: 'دوره‌های غیرحضوری',
  },
  verify: {
    label: 'استعلام گواهی‌نامه',
    path: '/verify',
    line: 'استعلام گواهی‌نامه',
  },
  blog: {
    label: 'مقاله‌های آموزشی بازیگری',
    path: '/blog',
    line: 'مقاله‌های آموزشی',
  },
  courses: {
    label: 'دوره‌های حضوری',
    path: '/courses',
    line: 'جزئیات دوره‌ها',
  },
  play: {
    label: 'بازی تعاملی سایت',
    path: '/play',
    line: 'بازی تعاملی',
  },
  book: {
    label: 'معرفی و سفارش کتاب',
    path: '/social-responsibility',
    line: 'معرفی و سفارش کتاب',
  },
  actors: {
    label: 'بانک بازیگران',
    path: '/actors',
    line: 'بانک بازیگران',
  },
};

export function analyzeIntent(question, history = []) {
  const q = normalize(question);

  let best = null;
  for (const rule of INTENT_RULES) {
    let hits = 0;
    for (const w of rule.words) if (q.includes(normalize(w))) hits += 1;
    if (!hits) continue;
    const score = hits * rule.weight;
    if (!best || score > best.score) best = { key: rule.key, score, next: rule.next, hits };
  }

  // نشانهٔ آمادگی: اگر در چند پیام اخیر هم دربارهٔ ثبت‌نام یا هزینه پرسیده،
  // یعنی جدی است و باید مستقیم‌تر هدایت شود.
  const recent = history.slice(-3).map((m) => normalize(m.body)).join(' ');
  const warm = /ثبت|نام نویسی|شهریه|هزینه|رایگان|شروع|دوره/.test(recent);

  return {
    key: best?.key || 'general',
    next: best?.next || (warm ? 'register' : 'courses'),
    warm,
  };
}

// ── ساخت پاسخ ───────────────────────────────────────────────────────
// خروجی: { text, path }
// text بدون لینک نوشته می‌شود؛ لینک در انتها به‌صورت آدرس کامل می‌آید تا در
// رابط چت قابل کلیک شود.

const OPENERS = {
  ready: 'چه خوب که می‌خواهید شروع کنید!',
  price: 'خبر خوب این است که',
  where: 'خیالتان راحت باشد،',
  when: 'دربارهٔ زمان‌بندی:',
  age: 'برای هر ردهٔ سنی مسیر جدا داریم.',
  experience: 'برای شروع، هیچ پیش‌نیازی لازم نیست.',
  audition: 'برای تست بازیگری،',
  certificate: 'دربارهٔ مدرک و گواهی‌نامه:',
  online: 'بله، مسیر غیرحضوری هم داریم.',
  acting_tips: 'برای یادگیری بازیگری،',
  contact: 'در خدمتیم!',
  complaint: 'متأسفم که این تجربه را داشتید.',
  thanks: 'ممنون از شما!',
  general: 'خوشحالم که پرسیدید.',
};

// پاسخ را با لحن انسانی می‌چیند. متن سایت هستهٔ پاسخ است و این لایه فقط
// سلام، پیوند و قدم بعدی اضافه می‌کند.
// `direct` برای وقتی است که پاسخ از یک مدخلِ مشخص آمده و باید همان صفحه
// پیشنهاد شود، نه قدم بعدیِ عمومیِ نیت (کتاب → صفحهٔ کتاب، نه فرم ثبت‌نام).
export function composeReply({ core, path, intent, name = '', direct = null }) {
  const who = String(name || '').trim();
  const greet = who ? `${who} عزیز، ` : '';
  const opener = OPENERS[intent.key] || OPENERS.general;

  // اگر پاسخ سایت خودش با سلام یا جملهٔ خبری شروع می‌شود، تکرارش نمی‌کنیم.
  const body = tidy(String(core || '').trim());
  const startsNaturally = /^(بله|خیر|در حال حاضر|آموزش|دوره|شهریه|هزینه|شماره|نشانی|برای)/.test(body);

  let text = startsNaturally
    ? `${greet}${body}`
    : `${greet}${opener} ${body}`;

  // قدم بعدی: فقط اگر نیت واقعی بود و لینک معتبر داشت. اگر `direct` داده
  // شده باشد (پاسخ آموخته‌شده با صفحهٔ مشخص خودش)، همان اولویت دارد.
  const step = direct
    ? { label: 'صفحهٔ مرتبط', path: direct.path, line: direct.line || 'همین صفحه' }
    : intent.next ? NEXT_STEP[intent.next] : null;
  const url = step ? absoluteUrl(step.path) : null;

  // لینک همیشه در یک خط کوتاه جدا می‌آید. پاسخ بلند، لینک را از دید
  // بازدیدکننده بیرون می‌برد؛ این خط باید آخرین چیزی باشد که می‌بیند و
  // یک‌خطی جا شود.
  if (step && url && !text.includes(url)) {
    text = `${text}\n\n${step.line}: ${url}`;
  }

  return { text, path: step?.path || null };
}

// پاسخ آمادهٔ نبودِ اطلاعات، با لحن و قدم بعدی.
export function composeFallback() {
  return {
    text: 'این مورد را در اطلاعات سایت پیدا نکردم و نمی‌خواهم حدس بزنم. پیام‌تان برای همکاران ثبت شد. اگر عجله دارید، با ۰۲۱-۹۱۰۹۰۹۳۴ تماس بگیرید.',
    path: '/faq',
  };
}

// پاسخ خوش‌آمد و دعوت به گفت‌وگو.
export function composeGreeting() {
  return {
    text: 'سلام و وقت بخیر! هر ساعت از شبانه‌روز همین‌جا در خدمت هستم.\n\nدربارهٔ دوره‌ها، هزینه، شعبه، ثبت‌نام یا گواهی‌نامه بپرسید.',
    path: '/courses',
  };
}

// وقتی کاربر تشکر می‌کند، پاسخ کوتاه و گرم.
export function composeThanks() {
  return {
    text: 'خواهش می‌کنم، کاری نکردم! اگر خواستید قدم بعدی را برداریم، ثبت‌نام رایگان همین‌جاست. موفق باشید.',
    path: '/register',
  };
}

// وقتی کاربر ناراضی است: اول همدلی، بعد راه پیگیری واقعی.
export function composeComplaint() {
  return {
    text: 'متأسفم که این تجربه را داشتید. پیام شما با اولویت برای مدیر پشتیبانی ثبت شد. اگر شماره‌تان را همین‌جا بنویسید، زودتر تماس می‌گیریم.',
    path: '/faq',
  };
}
