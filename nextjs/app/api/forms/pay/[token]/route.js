import { prisma } from '@/lib/prisma';
import { zibalRequest, isZibalConfigured, siteUrl } from '@/lib/zibal';
import { responseMobile } from '@/lib/forms';

export const dynamic = 'force-dynamic';

// پرداخت قسط بعدی از صفحهٔ اقساط (بدون حساب کاربری، فقط با توکنِ همان ثبت‌نام).
// همیشه «اولین قسطِ پرداخت‌نشده» پرداخت می‌شود؛ کاربر نمی‌تواند مبلغ را دستکاری
// کند چون مبلغ از دیتابیس خوانده می‌شود، نه از درخواست.
export async function POST(request, { params }) {
  const site = siteUrl();
  const { token } = await params;

  const backTo = (query = '') => Response.redirect(`${site}/installments/${token}${query}`, 303);

  if (!/^[a-f0-9]{32}$/.test(String(token || ''))) return backTo('?error=invalid');

  const response = await prisma.formResponse.findUnique({
    where: { payToken: token },
    include: {
      form: { select: { title: true, fields: true } },
      installments: { orderBy: { number: 'asc' } },
    },
  });
  if (!response) return backTo('?error=invalid');

  const next = response.installments.find((i) => i.status !== 'paid');
  if (!next) return backTo();

  if (!isZibalConfigured()) return backTo('?error=gateway');

  const fields = Array.isArray(response.form?.fields) ? response.form.fields : [];
  const data = response.data && typeof response.data === 'object' ? response.data : {};

  const r = await zibalRequest({
    amountToman: next.amount,
    orderId: next.id,
    description: `${response.form?.title || 'ثبت‌نام'} — قسط ${next.number}`.slice(0, 200),
    mobile: responseMobile(fields, data),
  });

  if (!r.ok) return backTo('?error=gateway');

  await prisma.formInstallment.update({
    where: { id: next.id },
    data: { gatewayTrackId: r.trackId },
  });

  return Response.redirect(r.startUrl, 303);
}
