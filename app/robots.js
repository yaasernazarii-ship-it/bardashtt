export const dynamic = 'force-dynamic';

// خزنده‌ها و ربات‌های بازیابیِ موتورهای هوش مصنوعی که باید محتوای عمومی سایت را
// ببینند تا بتوانند این آموزشگاه را در پاسخ‌هایشان پیشنهاد بدهند.
// تفکیک عمدی از ربات‌های آموزشیِ عمومی (GPTBot/ClaudeBot/CCBot) که محتوا را
// برای آموزش مدل می‌برند: از ۲۰۲۶-۱۲-۲۰ گروه جست‌وجو مجاز و گروه آموزش مدل
// به‌طور کامل مسدود است تا محتوای سایت خوراک آموزش مدل‌های رقبا نشود.
const AI_SEARCH_BOTS = [
  'OAI-SearchBot',      // جست‌وجوی ChatGPT
  'ChatGPT-User',       // وقتی کاربر لینک را به ChatGPT می‌دهد
  'Claude-SearchBot',   // جست‌وجوی Claude
  'Claude-User',        // وقتی کاربر لینک را به Claude می‌دهد
  'PerplexityBot',      // نمایهٔ Perplexity
  'Perplexity-User',    // واکشی زندهٔ Perplexity
  'DuckAssistBot',      // DuckDuckGo AI
  'YouBot',             // You.com
  'Bingbot',            // نمایهٔ Bing که Copilot از آن می‌خواند
  'BingPreview',
  'Applebot',           // Siri و Spotlight
  'Amazonbot',          // پاسخ‌گویی Alexa (دستیار صوتی آمازون)
  'Meta-ExternalFetcher', // واکشی زندهٔ متا AI به‌درخواست کاربر
  'MistralAI-User',     // واکشی زندهٔ Le Chat به‌درخواست کاربر
];

const AI_TRAINING_BOTS = [
  'GPTBot',
  'ClaudeBot',
  'anthropic-ai',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
  'meta-externalagent',
  'cohere-ai',
  'Bytespider',
  'Diffbot',
  'Timpibot',
];

// همان مسیرهای خصوصی برای همهٔ ربات‌ها بسته است.
// صفحهٔ خودِ بازی و گزارش هر اجرا دادهٔ شخصی دارند و ایندکس نمی‌شوند؛ فقط
// صفحهٔ معرفی /play و /play/[slug] باز است.
const PRIVATE = ['/api/', '/dashboard/', '/profile', '/panel', '/cafe/admin', '/play/result/', '/play/*/start'];

export default function robots() {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: PRIVATE },
      { userAgent: AI_SEARCH_BOTS, allow: '/', disallow: PRIVATE },
      // ربات‌های آموزش مدل اجازهٔ خزش هیچ مسیری ندارند (robots فقط راهنمای
      // محترمانه است؛ لایهٔ اجرایی آن در nginx با مسدودکردن User-Agent است).
      { userAgent: AI_TRAINING_BOTS, disallow: '/' },
    ],
    sitemap: [
      'https://www.bardashtt.com/sitemap.xml',
      'https://www.bardashtt.com/image-sitemap.xml',
      'https://www.bardashtt.com/cafe/sitemap.xml',
    ],
    host: 'www.bardashtt.com',
  };
}
