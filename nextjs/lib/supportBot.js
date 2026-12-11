import { loadContent, splitLines } from './siteContent';
import { embedOne, chat, cosineSim, isAiConfigured } from './ai';
import { prisma } from './prisma';
import { siteIndex, searchSite, bestPassages, tokens } from './siteIndex';

// پاسخ‌گوی خودکار پشتیبانی — «پاسخ‌گو ۲۴ ساعته».
//
// مرجع پاسخ، خودِ سایت است: کل متن‌های پنل، مقالات مجله، اخبار، دوره‌ها و
// ویدئوهای آموزشی در یک فهرست ایندکس می‌شوند (lib/siteIndex.js) و پاسخ از
// همان متن‌ها بیرون کشیده می‌شود. هیچ پاسخ از پیش نوشته‌شده‌ای اینجا نیست؛
// اگر متنی در سایت نباشد، پاسخ هم ساخته نمی‌شود.
//
// ترتیب لایه‌ها:
// ۱) سلام و احوال‌پرسی → پاسخ کوتاه.
// ۲) جست‌وجو در فهرست سایت → بهترین جمله‌های همان متن سایت.
// ۳) اگر سرویس هوش مصنوعی در دسترس بود → بازنویسی روان‌تر همان منابع سایت.
// ۴) هیچ چیز پیدا نشد → صادقانه، بدون ساختن اطلاعات.

const SUPPORT_PROMPT = `تو پاسخ‌گوی پشتیبانی «خانواده برداشت» هستی؛ یک آموزشگاه بازیگری سینما.
پاسخ را کوتاه، گرم و دقیق به فارسی بده؛ حداکثر ۳ تا ۴ جمله.

قواعد سخت:
- فقط بر اساس «بخش‌هایی از سایت» که در ادامه می‌آید پاسخ بده. چیزی از خودت نساز و اطلاعات بیرونی اضافه نکن.
- قیمت، تخفیف، تاریخ شروع کلاس، ظرفیت یا شرطی که در متن سایت نیست را هرگز حدس نزن.
- اگر پاسخ در بخش‌های داده‌شده نبود، بگو این مورد را باید همکاران بررسی کنند و پیام برای تیم ثبت شد.
- هرگز نگو که تو هوش مصنوعی یا ربات هستی؛ اگر مستقیم پرسیدند، بگو پاسخ‌گوی خودکار مجموعه هستی و همکاران هم پیام را می‌بینند.
- اطلاعات شخصی کاربر را درخواست نکن. لینک را فقط وقتی لازم بود بده.`;

// پیام‌هایی که سؤال نیستند و جست‌وجو را بی‌دلیل شلوغ می‌کنند.
const GREETINGS = ['سلام', 'درود', 'وقت بخیر', 'صبح بخیر', 'شب بخیر', 'خسته نباشید', 'ممنون', 'مرسی', 'خداحافظ'];

function isOnlyGreeting(question) {
  const q = tokens(question).join(' ');
  if (!q) return true;
  const rest = GREETINGS.reduce((acc, g) => acc.replace(g, ' '), String(question || ''))
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // اگر پس از برداشتن احوال‌پرسی، فقط یک واژهٔ کوتاه مانده باشد، سؤال واقعی نیست.
  return rest.split(' ').filter((w) => w.length >= 3).length === 0;
}

const BASE = 'https://www.bardashtt.com';

function withLink(answer, url) {
  if (!url) return answer;
  const abs = url.startsWith('http') ? url : `${BASE}${url}`;
  if (answer.includes(abs)) return answer;
  return `${answer}\n\nبیشتر: ${abs}`;
}

// جست‌وجوی معنایی در دانش‌نامهٔ مدیر (کتاب و منابع تأییدشده). این هم بخشی از
// محتوای تأییدشدهٔ مجموعه است و به همان منابع سایت اضافه می‌شود.
async function knowledgeContext(question, topK = 4) {
  try {
    const [bookCount, knowledgeCount] = await Promise.all([
      prisma.bookChunk.count(),
      prisma.aiKnowledgeChunk.count(),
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
      .filter((item) => Number.isFinite(item.score) && item.score > 0.22)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    if (!scored.length) return '';
    return scored.map((item, i) => `[منبع ${i + 1}: ${item.source}]\n${item.content}`).join('\n\n');
  } catch {
    return '';
  }
}

// پاسخ خودکار به یک پیام پشتیبانی.
// خروجی: { answer, source, url }
// source: 'greeting' | 'site' | 'ai' | 'none'
export async function answerSupportMessage(question, { history = [] } = {}) {
  if (isOnlyGreeting(question)) {
    return {
      answer: 'سلام و وقت بخیر! هر ساعت از شبانه‌روز همین‌جا در خدمت هستیم. سؤال‌تان را بنویسید؛ دربارهٔ دوره‌ها، ثبت‌نام، هزینه، شعب، گواهی‌نامه یا هر موضوع دیگری که در سایت آمده.',
      source: 'greeting',
      url: null,
    };
  }

  // ۱) جست‌وجو در کل محتوای سایت.
  let hits = [];
  try {
    const entries = await siteIndex();
    hits = searchSite(question, entries, { topN: 4 });
  } catch { hits = []; }

  // ۲) اگر سرویس هوش مصنوعی در دسترس بود، پاسخ از همان منابع سایت بازنویسی
  //    می‌شود (روان‌تر و با درک بهتری از پرسش). اعتبار تمام‌شده یا خطای شبکه،
  //    ما را به پاسخ متنی خود سایت برمی‌گرداند.
  if (isAiConfigured()) {
    try {
      const sitePassages = hits.length
        ? hits.map((h, i) => `[بخش ${i + 1} از سایت — ${h.title} (${BASE}${h.url})]\n${bestPassages(h, question, { maxSentences: 5, maxChars: 1200 })}`).join('\n\n')
        : '';
      const kb = await knowledgeContext(question);
      const context = [sitePassages, kb].filter(Boolean).join('\n\n');

      if (context) {
        const messages = [
          { role: 'system', content: SUPPORT_PROMPT },
          ...history.slice(-4).map((m) => ({
            role: m.role === 'visitor' ? 'user' : 'assistant',
            content: String(m.body || '').slice(0, 500),
          })),
          { role: 'user', content: `بخش‌هایی از سایت:\n\n${context}\n\n---\nپیام بازدیدکننده: ${question}` },
        ];
        const answer = (await chat(messages, { temperature: 0.25, maxTokens: 400 })).trim();
        if (answer) {
          return { answer: withLink(answer, hits[0]?.url || null), source: 'ai', url: hits[0]?.url || null };
        }
      }
    } catch { /* اعتبار یا شبکه؛ به پاسخ متنی سایت برمی‌گردیم */ }
  }

  // ۳) پاسخ متنی از خود سایت، بدون هیچ واسطه‌ای.
  if (hits.length) {
    const top = hits[0];
    let answer = bestPassages(top, question);
    // پاسخ خیلی کوتاه (مثل یک جملهٔ ناقص) با عنوان همان بند کامل می‌شود تا
    // بازدیدکننده بداند این جمله دربارهٔ چیست.
    if (answer.length < 90 && top.title && !answer.includes(top.title.slice(0, 18))) {
      answer = `${top.title}: ${answer}`;
    }
    // پاسخ چت باید کوتاه باشد؛ اگر بند انتخابی بلند شد، در مرز جمله بریده
    // می‌شود. جملهٔ کمکی از مدخل دوم عمداً اضافه نمی‌شود: در تجربهٔ تست،
    // بیشتر اوقات جمله‌ای بی‌ربط به پاسخ می‌چسباند.
    if (answer.length > 420) {
      const cut = answer.slice(0, 420);
      const lastStop = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('؟'), cut.lastIndexOf('!'));
      answer = lastStop > 160 ? `${cut.slice(0, lastStop + 1)}` : `${cut.trim()}…`;
    }
    return { answer: withLink(answer, top.url), source: 'site', url: top.url };
  }

  // ۴) هیچ چیز در سایت پیدا نشد: صادقانه، بدون ساختن اطلاعات.
  return {
    answer: 'این مورد را در محتوای سایت پیدا نکردم. پیام شما برای همکاران ما ثبت شد و در اولین فرصت پاسخ می‌دهند. اگر عجله دارید می‌توانید با شمارهٔ ۰۲۱-۹۱۰۹۰۹۳۴ تماس بگیرید.',
    source: 'none',
    url: '/faq',
  };
}
