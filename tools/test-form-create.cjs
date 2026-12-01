const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const FIELDS = [
  { id: 'f_name', type: 'text', label: 'نام و نام خانوادگی', required: true },
  { id: 'f_phone', type: 'tel', label: 'شمارهٔ تماس', required: true },
  { id: 'f_email', type: 'email', label: 'ایمیل', required: false },
  { id: 'f_course', type: 'select', label: 'دورهٔ مورد نظر', required: true, options: ['بازیگری', 'کارگردانی', 'فیلمنامه‌نویسی'] },
  { id: 'f_level', type: 'radio', label: 'سطح', required: false, options: ['مبتدی', 'متوسط', 'پیشرفته'] },
  { id: 'f_days', type: 'checkbox', label: 'روزهای مناسب', required: false, options: ['شنبه', 'دوشنبه', 'چهارشنبه'] },
  { id: 'f_note', type: 'textarea', label: 'توضیح', required: false },
];

async function main() {
  await prisma.form.deleteMany({ where: { slug: 'test-form-e2e' } });
  const form = await prisma.form.create({
    data: {
      slug: 'test-form-e2e',
      title: 'فرم آزمایشی ثبت‌نام',
      description: 'این فرم فقط برای بررسی فنی ساخته شده است.',
      status: 'published',
      fields: FIELDS,
    },
  });
  console.log('created', form.id, form.slug);
}

main().finally(() => prisma.$disconnect());
