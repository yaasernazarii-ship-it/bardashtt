const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const FIELDS = [
  { id: 'f_name', type: 'text', label: 'نام و نام خانوادگی', required: true, placeholder: 'مثلاً علی رضایی' },
  { id: 'f_phone', type: 'tel', label: 'شمارهٔ تماس', required: true, placeholder: '۰۹۱۲۳۴۵۶۷۸۹' },
  { id: 'f_email', type: 'email', label: 'ایمیل', required: false, help: 'اختیاری؛ برای ارسال اطلاعیه‌های دوره.' },
  { id: 'f_course', type: 'select', label: 'دورهٔ مورد نظر', required: true, options: ['مقدماتی', 'تکمیلی', 'اردو', 'پیشرفته', 'فیلمسازی'] },
  { id: 'f_age', type: 'radio', label: 'ردهٔ سنی', required: true, options: ['نوجوان', 'جوان', 'بزرگسال'] },
  { id: 'f_branch', type: 'select', label: 'محل برگزاری', required: false, options: ['تهران', 'مازندران', 'تفاوتی ندارد'] },
  { id: 'f_note', type: 'textarea', label: 'توضیح یا سؤال', required: false, placeholder: 'هر چیزی که بهتر است بدانیم…' },
];

async function main() {
  const form = await prisma.form.upsert({
    where: { slug: 'course-registration' },
    update: {},
    create: {
      slug: 'course-registration',
      title: 'ثبت‌نام دوره‌های بازیگری',
      description: 'فرم را کامل کنید؛ کارشناس آموزش برای هماهنگی و توضیح مراحل با شما تماس می‌گیرد.',
      status: 'published',
      fields: FIELDS,
      submitText: 'ارسال درخواست ثبت‌نام',
      successText: 'درخواست شما ثبت شد. تیم آموزش برای هماهنگی با شما تماس می‌گیرد.',
      notifyBale: true,
    },
  });
  console.log('form ready:', form.id, form.slug, form.status);
}

main().finally(() => prisma.$disconnect());
