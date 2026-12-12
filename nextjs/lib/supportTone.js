import { normalize, tokens } from './siteIndex';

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
    line: 'اگر دوست داشتید، از همین‌جا ثبت‌نام رایگان را شروع کنید',
  },
  audition: {
    label: 'ثبت درخواست تست بازیگری',
    path: '/audition',
    line: 'برای تست بازیگری می‌توانید از همین‌جا درخواست بدهید',
  },
  online: {
    label: 'دوره‌های غیرحضوری',
    path: '/online-learning',
    line: 'دوره‌های غیرحضوری را از همین‌جا ببینید',
  },
  verify: {
    label: 'استعلام گواهی‌نامه',
    path: '/verify',
    line: 'اصالت گواهی را از همین‌جا می‌توانید بررسی کنید',
  },
  blog: {
    label: 'مقاله‌های آموزشی بازیگری',
    path: '/blog',
    line: 'این مقاله‌ها برای شروع خوب‌اند',
  },
  courses: {
    label: 'دوره‌های حضوری',
    path: '/courses',
    line: 'جزئیات دوره‌ها را از همین‌جا ببینید',
  },
  play: {
    label: 'بازی تعاملی سایت',
    path: '/play',
    line: 'بازی تعاملی را از همین‌جا امتحان کنید',
  },
  book: {
    label: 'معرفی و سفارش کتاب',
    path: '/social-responsibility',
    line: 'معرفی و سفارش کتاب را از همین‌جا ببینید',
  },
  actors: {
    label: 'بانک بازیگران',
    path: '/actors',
    line: 'بانک بازیگران را از همین‌جا ببینید',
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

const CLOSERS = [
  'سؤال دیگری داشتید، همین‌جا بنویسید.',
  'اگر ابهامی ماند، بپرسید.',
  'هر وقت خواستید، همین‌جا هستم.',
];

// پاسخ را با لحن انسانی می‌چیند. متن سایت هستهٔ پاسخ است و این لایه فقط
// سلام، پیوند و قدم بعدی اضافه می‌کند.
export function composeReply({ core, path, intent, name = '' }) {
  const who = String(name || '').trim();
  const greet = who ? `${who} عزیز، ` : '';
  const opener = OPENERS[intent.key] || OPENERS.general;

  // اگر پاسخ سایت خودش با سلام یا جملهٔ خبری شروع می‌شود، تکرارش نمی‌کنیم.
  const body = String(core || '').trim();
  const startsNaturally = /^(بله|خیر|در حال حاضر|آموزش|دوره|شهریه|هزینه|شماره|نشانی|برای)/.test(body);

  let text = startsNaturally
    ? `${greet}${body}`
    : `${greet}${opener} ${body}`;

  // قدم بعدی: فقط اگر نیت واقعی بود و لینک معتبر داشت.
  const step = intent.next ? NEXT_STEP[intent.next] : null;
  const url = step ? absoluteUrl(step.path) : null;

  // اگر پاسخ خودش گفت «فرم ثبت‌نام را پر کنید»، تکرار خط CTA فقط حشو است؛
  // در آن حالت فقط لینک کوتاه اضافه می‌شود.
  const alreadyMentionsAction = /ثبت‌?\s*نام|فرم|درخواست/.test(body) && intent.next === 'register';
  if (alreadyMentionsAction && url && !text.includes(url)) {
    text = `${text}\n\nلینک مستقیم: ${url}`;
  } else if (step && url && !text.includes(url)) {
    text = `${text}\n\n${step.line}: ${url}`;
  } else if (!url) {
    // بدون لینک: یک جملهٔ انسانی ببندد تا پاسخ خشک نماند.
    const closer = CLOSERS[Math.floor(body.length / 90) % CLOSERS.length];
    if (!text.endsWith(closer)) text = `${text}\n\n${closer}`;
  }

  return { text, path: step?.path || null };
}

// پاسخ آمادهٔ نبودِ اطلاعات، با لحن و قدم بعدی.
export function composeFallback() {
  return {
    text: 'این مورد را در اطلاعات سایت پیدا نکردم و نمی‌خواهم چیزی از خودم بگویم که درست نباشد. پیام شما برای همکاران ما ثبت شد و در اولین فرصت پاسخ می‌دهند. اگر عجله دارید، با شمارهٔ ۰۲۱-۹۱۰۹۰۹۳۴ تماس بگیرید یا همین‌جا شماره‌تان را بگذارید تا تماس بگیریم.',
    path: '/faq',
  };
}

// پاسخ خوش‌آمد و دعوت به گفت‌وگو.
export function composeGreeting() {
  return {
    text: 'سلام و وقت بخیر! خوش آمدید. هر ساعت از شبانه‌روز همین‌جا در خدمت هستم.\n\nمی‌توانم دربارهٔ دوره‌ها، هزینه، شعب، ثبت‌نام، تست بازیگری یا گواهی‌نامه راهنمایی‌تان کنم. چه چیزی می‌خواهید بدانید؟',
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
    text: 'متأسفم که این تجربه را داشتید و ممنون که گفتید. پیام شما را با اولویت برای مدیر پشتیبانی ثبت می‌کنم تا شخصاً پیگیری کند. اگر شمارهٔ تماس‌تان را همین‌جا بگذارید، زودتر با شما تماس می‌گیریم.',
    path: '/faq',
  };
}
