import { loadContent, splitLines } from './siteContent';
import { embedOne, chat, cosineSim, isAiConfigured } from './ai';
import { prisma } from './prisma';
import { siteIndex, searchSite, bestPassages, tokens } from './siteIndex';
import {
  analyzeIntent, composeReply, composeGreeting, composeThanks,
  composeComplaint, composeFallback, absoluteUrl,
} from './supportTone';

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
مثل یک همکار مهربان و باتجربه بنویس که تلفن آموزشگاه را جواب داده — نه مثل یک برگهٔ سایت.
پاسخ را کوتاه و گرم به فارسی بده؛ حداکثر ۳ تا ۴ جمله. اول به خواستهٔ کاربر واکنش نشان بده، بعد جواب بده، و در پایان یک قدم بعدی روشن پیشنهاد کن (مثلاً ثبت‌نام رایگان).
از واژه‌هایی مثل «کاربر گرامی» و جمله‌های اداری پرهیز کن. اگر کاربر مردد است، تشویقش کن بدون فشار.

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

// متن سایت گاهی نشانه‌گذاری مارک‌داون دارد (`**متد پنج سؤال**`). چت مارک‌داون
// را رندر نمی‌کند، پس ستاره‌ها عیناً به بازدیدکننده نشان داده می‌شدند.
function plain(text) {
  return String(text || '')
    .replace(/\*\*|__|`/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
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

// اگر پاسخ از مدخل خودِ یک بخش آمده باشد (کتاب، بازی)، قدم بعدی همان بخش
// است، نه پیشنهاد کلی ثبت‌نام؛ وگرنه کاربری که قیمت کتاب را پرسیده به فرم
// ثبت‌نام دوره فرستاده می‌شود.
function stepFor(top, intent) {
  if (top?.kind === 'book') return 'book';
  if (top?.url === '/play') return 'play';
  if (top?.url === '/actors') return 'actors';
  return intent.next;
}

// پاسخ خودکار به یک پیام پشتیبانی.
// خروجی: { answer, source, url }
// source: 'greeting' | 'site' | 'ai' | 'none'
export async function answerSupportMessage(question, { history = [] } = {}) {
  const intent = analyzeIntent(question, history);

  // تشکر و نارضایتی اول بررسی می‌شوند: پیام «ممنون» هم احوال‌پرسی است، ولی
  // پاسخش «سلام، چه چیزی می‌خواهید بدانید؟» نیست.
  if (intent.key === 'thanks') {
    const t = composeThanks();
    return { answer: t.text, source: 'thanks', url: t.path };
  }
  if (intent.key === 'complaint') {
    const c = composeComplaint();
    return { answer: c.text, source: 'complaint', url: c.path };
  }

  if (isOnlyGreeting(question)) {
    const g = composeGreeting();
    return { answer: g.text, source: 'greeting', url: g.path };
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
        const answer = plain(await chat(messages, { temperature: 0.25, maxTokens: 400 }));
        if (answer) {
          const composed = composeReply({ core: answer, path: hits[0]?.url, intent: { ...intent, next: stepFor(hits[0], intent) }, name: '' });
          return { answer: composed.text, source: 'ai', url: composed.path || hits[0]?.url || null };
        }
      }
    } catch { /* اعتبار یا شبکه؛ به پاسخ متنی سایت برمی‌گردیم */ }
  }

  // ۳) پاسخ متنی از خود سایت، بدون هیچ واسطه‌ای.
  if (hits.length) {
    const top = hits[0];
    let answer = plain(bestPassages(top, question));
    // پاسخ خیلی کوتاه (مثل یک جملهٔ ناقص) با عنوان همان بند کامل می‌شود تا
    // بازدیدکننده بداند این جمله دربارهٔ چیست. ولی اگر عنوان خودش یک پرسش
    // باشد (پرسش‌های متداول)، چسباندنش به پاسخ جمله را خراب می‌کند:
    // «آیا بدون سابقه هم می‌توانم شرکت کنم؟: دوره‌های مقدماتی…». در آن حالت
    // پاسخ به‌تنهایی خوانده می‌شود و پرسش از بافت پیدا است.
    const isQuestionTitle = /[?؟]\s*$/.test(String(top.title || ''));
    if (!isQuestionTitle && answer.length < 90 && top.title && !answer.includes(top.title.slice(0, 18))) {
      answer = `${top.title}: ${answer}`;
    }
    // پاسخ چت باید کوتاه باشد؛ اگر بند انتخابی بلند شد، در مرز جمله بریده
    // می‌شود. جملهٔ کمکی از مدخل دوم عمداً اضافه نمی‌شود: در تجربهٔ تست،
    // بیشتر اوقات جمله‌ای بی‌ربط به پاسخ می‌چسباند.
    if (answer.length > 380) {
      const cut = answer.slice(0, 380);
      const lastStop = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('؟'), cut.lastIndexOf('!'));
      answer = lastStop > 150 ? `${cut.slice(0, lastStop + 1)}` : `${cut.trim()}…`;
    }

    // لحن و قدم بعدی. نیت کاربر تعیین می‌کند کدام صفحه پیشنهاد شود؛ اگر
    // نیت روشن نبود، صفحهٔ همان مدخلی که پاسخ از آن آمده.
    const composed = composeReply({
      core: answer,
      path: top.url,
      intent: { ...intent, next: stepFor(top, intent) },
      name: '',
    });

    return { answer: composed.text, source: 'site', url: composed.path || top.url };
  }

  // ۴) هیچ چیز در سایت پیدا نشد: صادقانه، با لحن و راه پیگیری.
  const fb = composeFallback();
  return { answer: fb.text, source: 'none', url: fb.path };
}
