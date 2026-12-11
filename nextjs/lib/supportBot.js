import { prisma } from './prisma';
import { embedOne, chat, cosineSim, isAiConfigured } from './ai';
import { loadContent, splitLines } from './siteContent';

// پاسخ‌گوی خودکار پشتیبانی — همان چیزی که «پاسخگو ۲۴ ساعته» را راست می‌کند.
//
// دو لایه دارد:
// ۱) لایهٔ فوری و رایگان: تطبیق واژه‌ای با پرسش‌های متداول پنل و واقعیت‌های
//    ثابت سایت. بدون هیچ سرویس بیرونی جواب می‌دهد، پس حتی وقتی اعتبار سرویس
//    هوش مصنوعی تمام شده باشد، بازدیدکننده بی‌پاسخ نمی‌ماند.
// ۲) لایهٔ هوشمند: اگر سؤال در پرسش‌های متداول نبود و سرویس هوش مصنوعی
//    پیکربندی‌شده بود، از دانش‌نامه و واقعیت‌ها پاسخ می‌سازد.
// اگر هیچ‌کدام نتوانستند، صادقانه می‌گوید پیام برای همکاران ثبت شد.
//
// پیام بازدیدکننده در همهٔ حالت‌ها برای مدیر می‌ماند.

const SUPPORT_PROMPT = `تو پاسخ‌گوی پشتیبانی «خانواده برداشت» هستی؛ یک آموزشگاه بازیگری سینما.
پاسخ را کوتاه، گرم و دقیق به فارسی بده؛ حداکثر ۳ تا ۴ جمله.

قواعد سخت:
- فقط بر اساس «واقعیت‌های سایت» و «منابع» که در ادامه می‌آید پاسخ بده. چیزی از خودت نساز.
- قیمت، تخفیف، تاریخ شروع کلاس، ظرفیت یا شرایطی که در منابع نیست را هرگز حدس نزن.
- اگر پاسخ در منابع نبود، بگو که این مورد را باید همکاران بررسی کنند و پیام برای تیم ثبت شد.
- هرگز نگو که تو هوش مصنوعی یا ربات هستی؛ اگر مستقیم پرسیدند، بگو پاسخ‌گوی خودکار مجموعه هستی و همکاران هم پیام را می‌بینند.
- اطلاعات شخصی کاربر را درخواست نکن. لینک ثبت‌نام را فقط وقتی لازم بود بده.`;

// ── نرمال‌سازی فارسی ────────────────────────────────────────────────
// یکسان‌سازی ی/ك، حذف اعراب و نشانه‌ها تا «هزینه» و «هزينه» یکی شمرده شوند.
function normalize(text) {
  return String(text || '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[‌‏‎]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// واژه‌های پرتکرار که معنای پرسش را نمی‌سازند.
const STOP = new Set([
  'و', 'در', 'به', 'از', 'که', 'این', 'آن', 'را', 'با', 'برای', 'است', 'هست',
  'می', 'شود', 'شده', 'کنم', 'کنید', 'چیست', 'چه', 'چطور', 'چگونه', 'آیا',
  'من', 'شما', 'ما', 'یک', 'هم', 'یا', 'تا', 'بر', 'اما', 'اگر', 'بود', 'باشد',
  'خود', 'درباره', 'مورد', 'لطفا', 'سلام', 'ببخشید', 'ممنون',
]);

function tokens(text) {
  return normalize(text)
    .split(' ')
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

// ── لایهٔ فوری: پرسش‌های متداول و واقعیت‌های ثابت ─────────────────────
function siteFacts(t) {
  const read = (key, fallback = '') => (t ? (t(key) || fallback) : fallback);
  return [
    'دوره‌های حضوری بازیگری سینما در پنج مرحله برگزار می‌شود: مقدماتی، تکمیلی، اردو، پیشرفته و فیلم‌سازی.',
    'آموزش بازیگری در خانواده برداشت رایگان است و شهریه ندارد. شروع دوره هم پیش‌نیاز ندارد.',
    'برای ثبت‌نام رایگان به bardashtt.com/register بروید یا فرم درخواست عضویت را پر کنید.',
    'برای تست بازیگری به bardashtt.com/audition بروید و درخواست حضور در تست را ثبت کنید.',
    'دوره‌های غیرحضوری و آنلاین هم رایگان است: bardashtt.com/online-learning',
    'شعبه‌های ما در تهران (میدان فاطمی) و ساری (مازندران) فعال است.',
    'شمارهٔ تماس آموزشگاه ۰۲۱-۹۱۰۹۰۹۳۴ است.',
    'گواهی‌نامهٔ رسمی پایان دوره صادر می‌شود و اصالت آن از bardashtt.com/verify قابل استعلام است.',
    'بانک بازیگران برای فیلم‌سازان در bardashtt.com/actors در دسترس است.',
    'بنیان‌گذار مجموعه یاسر نظری است و متد آموزشی «پنج سؤال طلایی» از اوست.',
    'مسیر رشد هنرجو شامل هدف، عادت، تمرین، ارزیابی مهارت و بازخورد مربی است: bardashtt.com/growth-path',
    read('home.seo.text', ''),
    read('about.path.text', ''),
  ].filter(Boolean);
}

// آیتم‌های قابل پاسخ فوری: هر آیتم { q, a }.
async function faqBank() {
  let t = null;
  try { t = await loadContent(); } catch { t = null; }

  const fromPanel = [
    ...splitLines(t?.('home.faq.items')),
    ...splitLines(t?.('faq.g1.items')),
    ...splitLines(t?.('faq.g2.items')),
    ...splitLines(t?.('faq.g3.items')),
  ]
    .map((line) => {
      const i = line.indexOf('|');
      if (i < 0) return null;
      const q = line.slice(0, i).trim();
      const a = line.slice(i + 1).trim();
      return q && a ? { q, a } : null;
    })
    .filter(Boolean);

  // واقعیت‌های ثابت به شکل پرسش/پاسخ تا با همان موتور تطبیق پیدا شوند.
  const facts = siteFacts(t).map((a) => ({ q: a, a }));

  return [...fromPanel, ...facts];
}

// بهترین تطبیق را برمی‌گرداند یا null. آستانه عمداً سخت‌گیر است: پاسخ اشتباه
// بدتر از بی‌پاسخی است.
function bestMatch(question, bank) {
  const qTokens = tokens(question);
  if (!qTokens.length) return null;

  let best = null;
  for (const item of bank) {
    const itemTokens = new Set(tokens(`${item.q} ${item.a}`));
    let hits = 0;
    for (const w of qTokens) if (itemTokens.has(w)) hits++;
    const score = hits / qTokens.length;
    if (!best || score > best.score) best = { ...item, score, hits };
  }

  if (!best) return null;
  // دست‌کم دو واژهٔ مشترک و پوشش دست‌کم نیمی از واژه‌های پرسش.
  if (best.hits >= 2 && best.score >= 0.5) return best;
  // پرسش‌های کوتاه («قیمت؟») با یک واژهٔ کلیدی هم پذیرفته می‌شوند.
  if (best.hits >= 1 && qTokens.length <= 2 && best.score >= 0.5) return best;
  return null;
}

// ── تشخیص موضوع ─────────────────────────────────────────────────────
// تطبیق صرفاً واژه‌ای «کجا کلاس دارید» را به «شعب» وصل نمی‌کند، چون هیچ واژهٔ
// مشترکی ندارند. این جدول نیت‌ها، پرسش‌های رایج را با کلیدواژه‌های واقعی
// کاربران به پاسخ درست وصل می‌کند. ترتیب مهم است: خاص‌ترها بالاتر آمده‌اند.
const INTENTS = [
  {
    key: 'address',
    words: ['ادرس', 'آدرس', 'کجا', 'کجاست', 'کدام شهر', 'مکان', 'شعبه', 'شعب', 'نشانی', 'تهران', 'ساری', 'مازندران', 'حضوری کجا'],
    answer: 'کلاس‌های حضوری در دو شعبه برگزار می‌شود: تهران (میدان فاطمی) و ساری (بلوار طالقانی، روبه‌روی شهابی، طالقانی ۱۰، خانهٔ برداشت). برای دیدن جزئیات و مسیر، صفحهٔ تماس و سؤالات متداول را ببینید: bardashtt.com/faq',
  },
  {
    key: 'phone',
    words: ['تلفن', 'شماره', 'تماس', 'زنگ', 'موبایل', 'چنده', 'چند است'],
    answer: 'شمارهٔ تماس آموزشگاه ۰۲۱-۹۱۰۹۰۹۳۴ است. اگر ترجیح می‌دهید بنویسید، همین‌جا پیام بگذارید؛ پیام‌تان برای همکاران ثبت می‌شود.',
  },
  {
    key: 'price',
    words: ['هزینه', 'قیمت', 'شهریه', 'پول', 'پرداخت', 'تخفیف', 'رایگان', 'مجانی', 'چقدر'],
    answer: 'آموزش بازیگری در خانواده برداشت رایگان است و شهریه ندارد. برای شروع هم مدرک یا تجربهٔ قبلی لازم نیست. جزئیات ثبت‌نام در bardashtt.com/register آمده است.',
  },
  {
    key: 'register',
    words: ['ثبت نام', 'ثبتنام', 'ثبت', 'نام نویسی', 'عضویت', 'فرم', 'درخواست', 'شروع کنم', 'چطور شروع'],
    answer: 'برای ثبت‌نام رایگان، فرم درخواست عضویت را در bardashtt.com/register پر کنید. بعد از بررسی، مسیر آموزشی و زمان شروع برایتان اعلام می‌شود.',
  },
  {
    key: 'audition',
    words: ['تست', 'ادیشن', 'آدیشن', 'پذیرش', 'ازمون ورودی', 'ورودی'],
    answer: 'برای شرکت در تست بازیگری، درخواست خود را در bardashtt.com/audition ثبت کنید. مشخصات لازم همان‌جا خواسته می‌شود و زمان تست اعلام می‌گردد.',
  },
  {
    key: 'certificate',
    words: ['گواهی', 'مدرک', 'سرتیفیکیت', 'استعلام', 'اصالت', 'اعتبار مدرک'],
    answer: 'پس از تکمیل مسیر آموزشی و آزمون پایانی، گواهی‌نامهٔ رسمی صادر می‌شود. اصالت هر گواهی از bardashtt.com/verify با کد سریال چاپ‌شده روی آن قابل استعلام است.',
  },
  {
    key: 'online',
    words: ['انلاین', 'غیرحضوری', 'مجازی', 'اینترنتی', 'از خانه', 'دور'],
    answer: 'دوره‌های غیرحضوری هم داریم و رایگان است؛ مناسب کسانی که امکان حضور منظم در کلاس را ندارند. اطلاعات در bardashtt.com/online-learning آمده است.',
  },
  {
    key: 'actors',
    words: ['بانک بازیگر', 'انتخاب بازیگر', 'فیلمساز', 'رزومه', 'کستینگ'],
    answer: 'بانک بازیگران برای فیلم‌سازان در bardashtt.com/actors در دسترس است؛ هنرجویان می‌توانند رزومه و نمونه‌کار خود را برای دیده‌شدن ثبت کنند.',
  },
  {
    key: 'growth',
    words: ['مسیر رشد', 'پیشرفت', 'عادت', 'بازخورد', 'ارزیابی مهارت'],
    answer: 'مسیر رشد هنرجو شامل هدف‌گذاری، عادت‌های تمرین، تمرین‌های تحویلی با بازخورد مربی و ارزیابی مهارت در ده محور بازیگری است. توضیح کامل در bardashtt.com/growth-path آمده است.',
  },
  {
    key: 'founder',
    words: ['یاسر نظری', 'بنیانگذار', 'موسس', 'پنج سوال', 'متد'],
    answer: 'بنیان‌گذار خانواده برداشت یاسر نظری، کارگردان و نویسندهٔ سینماست. متد آموزشی مجموعه «پنج سؤال طلایی» است که معرفی آن در bardashtt.com/metod-panj-soal آمده است.',
  },
  {
    key: 'courses',
    words: ['دوره', 'کلاس', 'اموزش', 'سطح', 'مقدماتی', 'پیشرفته', 'چند مرحله', 'فیلمسازی'],
    answer: 'مسیر حضوری پنج مرحله دارد: مقدماتی، تکمیلی، اردو، پیشرفته و فیلم‌سازی. همهٔ مراحل رایگان‌اند و بر اساس آمادگی هنرجو پیش می‌روند. جزئیات در bardashtt.com/courses آمده است.',
  },
];

function detectIntent(question) {
  const q = normalize(question);
  let best = null;
  for (const intent of INTENTS) {
    let hits = 0;
    for (const w of intent.words) {
      if (q.includes(normalize(w))) hits += 1;
    }
    if (hits && (!best || hits > best.hits)) best = { ...intent, hits };
  }
  return best;
}

// پیام خالی از سؤال (سلام، ممنون، خداحافظ) نباید به موتور جست‌وجو برود.
const GREETINGS = ['سلام', 'درود', 'وقت بخیر', 'صبح بخیر', 'شب بخیر', 'خسته نباشید', 'ممنون', 'مرسی', 'خداحافظ'];
function isOnlyGreeting(question) {
  const q = normalize(question);
  if (!q) return false;
  const rest = GREETINGS.reduce((acc, g) => acc.split(normalize(g)).join(' '), q)
    .replace(/\s+/g, ' ')
    .trim();
  return rest.length <= 2;
}

// ── لایهٔ هوشمند ────────────────────────────────────────────────────
async function knowledgeContext(question, topK = 5) {
  const [bookCount, knowledgeCount] = await Promise.all([
    prisma.bookChunk.count().catch(() => 0),
    prisma.aiKnowledgeChunk.count().catch(() => 0),
  ]);
  if (!bookCount && !knowledgeCount) return '';

  const qVec = await embedOne(question);
  const [bookChunks, knowledgeChunks] = await Promise.all([
    prisma.bookChunk.findMany({ select: { content: true, embedding: true } }),
    prisma.aiKnowledgeChunk.findMany({
      select: { content: true, embedding: true, document: { select: { title: true } } },
    }),
  ]);

  const candidates = [
    ...bookChunks.map((item) => ({ ...item, source: 'کتاب متد پنج سؤال طلایی' })),
    ...knowledgeChunks.map((item) => ({ ...item, source: item.document.title })),
  ];

  const scored = candidates
    .map((item) => ({ ...item, score: cosineSim(qVec, item.embedding) }))
    .filter((item) => Number.isFinite(item.score) && item.score > 0.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  if (!scored.length) return '';
  return scored.map((item, i) => `[منبع ${i + 1}: ${item.source}]\n${item.content}`).join('\n\n');
}

// پاسخ خودکار به یک پیام پشتیبانی.
// خروجی: { answer, source } — source یکی از 'faq' | 'ai' | 'fallback'
export async function answerSupportMessage(question, { history = [] } = {}) {
  // ۰) سلام و احوال‌پرسی: پاسخ کوتاه و دعوت به پرسش.
  if (isOnlyGreeting(question)) {
    return {
      answer: 'سلام و وقت بخیر! هر ساعت از شبانه‌روز همین‌جا در خدمت هستیم. سؤال‌تان را بنویسید — دربارهٔ دوره‌ها، ثبت‌نام، هزینه، شعب یا گواهی‌نامه.',
      source: 'greeting',
    };
  }

  // ۱) تشخیص موضوع: پرسش‌های رایج کاربران، پیش از هر چیز.
  const intent = detectIntent(question);
  if (intent) return { answer: intent.answer, source: 'intent' };

  // ۲) لایهٔ فوری: تطبیق واژه‌ای با پرسش‌های متداول پنل.
  const bank = await faqBank().catch(() => []);
  const hit = bestMatch(question, bank);
  if (hit) return { answer: hit.a, source: 'faq' };

  // ۳) لایهٔ هوشمند: فقط اگر سرویس در دسترس باشد.
  if (isAiConfigured()) {
    try {
      let t = null;
      try { t = await loadContent(); } catch { t = null; }
      const facts = siteFacts(t).join('\n');
      const context = await knowledgeContext(question).catch(() => '');

      const messages = [
        { role: 'system', content: SUPPORT_PROMPT },
        ...history.slice(-4).map((m) => ({
          role: m.role === 'visitor' ? 'user' : 'assistant',
          content: String(m.body || '').slice(0, 500),
        })),
        {
          role: 'user',
          content: `واقعیت‌های سایت:\n${facts}\n\n${context ? `منابع مرتبط:\n\n${context}\n\n` : ''}---\nپیام بازدیدکننده: ${question}`,
        },
      ];
      const answer = (await chat(messages, { temperature: 0.3, maxTokens: 400 })).trim();
      if (answer) return { answer, source: 'ai' };
    } catch { /* اعتبار یا شبکه؛ به لایهٔ پایین می‌رویم */ }
  }

  // ۴) هیچ پاسخی پیدا نشد: صادقانه، بدون ساختن اطلاعات.
  return {
    answer: 'پیام شما ثبت شد و برای همکاران ما ارسال می‌شود؛ در اولین فرصت پاسخ می‌دهند. اگر عجله دارید می‌توانید با شمارهٔ ۰۲۱-۹۱۰۹۰۹۳۴ تماس بگیرید.',
    source: 'fallback',
  };
}
