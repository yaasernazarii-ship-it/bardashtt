// آزمون پاسخ‌گو روی دیتابیس واقعی. در پوشهٔ موقت اجرا می‌شود و بعد پاک می‌شود.
import { answerSupportMessage } from './lib/supportBot.js';
import { prisma } from './lib/prisma.js';
import { clearTaughtCache } from './lib/botBrain.js';

const single = [
  'آدرس آموزشگاه کجاست؟',
  'برای ثبت نام چه کار کنم؟',
  'قیمت کتاب متد پنج سوال طلایی چنده؟',
  'این بازی جدید سایت چیه؟',
  'بازیگرها رو کجا ببینم؟',
  'آخرین خبر سایت چیه؟',
  'سینمای پارس چیه؟',
  'دخترم ۱۲ سالشه می‌تونم ثبت‌نامش کنم؟',
  'هزینه دوره‌ها چقدره؟',
  'کلاس‌ها کجا برگزار میشه؟',
  'گواهی‌نامه چطور استعلام می‌شه؟',
  'دوره غیرحضوری دارید؟',
  'برای تست بازیگری چه لازمه؟',
  'ساعت کاری آموزشگاه چنده؟',
  'شماره تماس چنده؟',
  'ثبت‌نام رایگانه؟',
  'دوره‌های حضوری چه‌هایی هستند؟',
  'استادها کی هستن؟',
  'بیمه چیه؟',
  'کتاب پنج سوال طلایی چیه؟',
];

const engine = [
  { q: 'قیمت', label: 'مبهم: قیمت' },
  { q: 'دوره', label: 'مبهم: دوره' },
  { q: 'هزينه دوره ها چقدره', label: 'غلط تایپی: هزینه' },
  { q: 'شهريه دوره بازيگري چقده', label: 'غلط تایپی: شهریه' },
  { q: 'کلاس ها چند جلسه اس', label: 'ناشناخته' },
];

const conv = [
  { q: 'دوره‌های حضوری چه‌هایی هستند؟', label: 'پیام ۱' },
  { q: 'هزینه‌اش چنده؟', label: 'پیام ۲ (ادامه)' },
  { q: 'بیشتر توضیح بده', label: 'پیام ۳ (ادامه)' },
];

async function show(question, history = []) {
  const r = await answerSupportMessage(question, { history });
  console.log(`\n▸ ${question}`);
  console.log(`  [${r.source}] ${r.answer.replace(/\n/g, ' ⏎ ')}`);
  if (r.url) console.log(`  url: ${r.url}`);
  if (r.suggestions?.length) console.log(`  chips: ${r.suggestions.join(' | ')}`);
  return r;
}

async function main() {
  console.log('=== تک‌پرسش‌ها ===');
  for (const q of single) await show(q);

  console.log('\n=== موتور مستقل ===');
  for (const item of engine) await show(item.q);

  console.log('\n=== گفتگوی چندپیامه ===');
  const history = [];
  for (const turn of conv) {
    const r = await show(turn.q, history);
    history.push({ role: 'visitor', body: turn.q });
    history.push({ role: 'bot', body: r.answer });
  }

  console.log('\n=== پاسخ آموخته‌شده ===');
  const taught = await prisma.botAnswer.create({
    data: {
      question: 'کلاس‌ها چند جلسه است؟',
      answer: 'هر دورهٔ حضوری ۱۲ جلسهٔ سه‌ساعته است و هفته‌ای دو جلسه برگزار می‌شود.',
      url: '/courses',
    },
  });
  clearTaughtCache();
  await show('کلاس‌ها چند جلسه است؟');
  await show('هر دوره چند جلسه داره؟');
  await prisma.botAnswer.delete({ where: { id: taught.id } });
  clearTaughtCache();
  console.log('\n(پاسخ آزمایشی حذف شد)');

  const unknown = await prisma.botUnknown.count();
  console.log(`\nپرسش‌های بی‌پاسخ ثبت‌شده در این آزمون: ${unknown}`);
}

main().catch((e) => { console.error('PROBE_FAIL', e); process.exit(1); }).finally(() => prisma.$disconnect());
