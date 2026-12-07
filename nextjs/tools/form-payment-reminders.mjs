// اجرای دوره‌ای (Cron) یادآوریِ پیامکیِ ثبت‌نام‌های نیمه‌کاره (فرم پرداخت‌دار که پولش داده نشده).
// روی سرور هر ۱۵ دقیقه اجرا می‌شود؛ هیچ HTTP endpoint یا سرویس جدیدی لازم نیست.
// اجرا: cd /var/www/bardasht-nextjs && node tools/form-payment-reminders.mjs
import 'dotenv/config';
import { prisma } from '../lib/prisma.js';
import { sendFormPaymentReminders } from '../lib/formPaymentReminders.js';

async function main() {
  const startedAt = new Date();
  try {
    const summary = await sendFormPaymentReminders();
    console.log(
      `${startedAt.toISOString()} form-payment-reminders: checked=${summary.checked} sent=${summary.sent} failed=${summary.failed} skipped=${summary.skipped}${summary.disabled ? ' (disabled)' : ''}`
    );
  } catch (err) {
    console.error(`${startedAt.toISOString()} form-payment-reminders: ERROR`, err?.message || err);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main();
