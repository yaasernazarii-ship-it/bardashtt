import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { hashPassword } from '@/lib/password';
import { removeLocalUploads } from '@/lib/uploadCleanup';
import { archiveRejectedSignup } from '@/lib/signupNotify';

const ACTIONS = ['approve', 'reject'];

export async function PATCH(request, { params }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const action = body.action;
  const note = String(body.note || '').trim().slice(0, 400) || null;

  if (!ACTIONS.includes(action)) {
    return Response.json({ ok: false, error: 'عملیات نامعتبر است.' }, { status: 400 });
  }

  const req = await prisma.signupRequest.findUnique({ where: { id } });
  if (!req) return Response.json({ ok: false, error: 'درخواست یافت نشد.' }, { status: 404 });

  // رد کردن = ثبت گزارش در «بله» و سپس حذف کاملِ اطلاعات. اگر گزارش نرسد، حذفی انجام نمی‌شود.
  if (action === 'reject') {
    try {
      await archiveRejectedSignup(
        { ...req, adminNote: note },
        { rejectedBy: user.displayName || user.username || null },
      );
    } catch (err) {
      console.error('archiveRejectedSignup failed:', err?.message || err);
      return Response.json({
        ok: false,
        error: 'گزارش این درخواست به ربات بله نرسید، پس هیچ اطلاعاتی حذف نشد. اتصال ربات را بررسی و دوباره تلاش کنید.',
      }, { status: 502 });
    }

    await prisma.signupRequest.delete({ where: { id } });
    await removeLocalUploads([req.idCardImage]);
    return Response.json({ ok: true, status: 'deleted' });
  }

  // تأیید: نام کاربری و رمز عبور لازم است.
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return Response.json({ ok: false, error: 'نام کاربری باید ۳ تا ۳۲ کاراکتر انگلیسی/عدد باشد.' }, { status: 400 });
  }
  if (password.length < 6) {
    return Response.json({ ok: false, error: 'رمز عبور حداقل ۶ کاراکتر باشد.' }, { status: 400 });
  }

  // فیلمساز ممکن است شماره تماس نداشته باشد؛ چون شماره در مدل کاربر یکتا و الزامی است،
  // برای فیلمساز یک شناسه‌ی یکتای جایگزین بر پایه‌ی کد ملی می‌سازیم.
  const accountPhone = (req.phone && req.phone.length >= 10)
    ? req.phone
    : `fm${req.nationalId || req.id}`;

  // نام کاربری نباید متعلق به حساب دیگری باشد.
  const taken = await prisma.user.findFirst({ where: { username, phone: { not: accountPhone } } });
  if (taken) {
    return Response.json({ ok: false, error: 'این نام کاربری قبلاً استفاده شده است.' }, { status: 409 });
  }

  const displayName = `${req.firstName} ${req.lastName}`.trim();
  const passwordHash = hashPassword(password);
  const role = req.role === 'filmmaker' ? 'filmmaker' : 'student';
  // وضعیت تحصیلی هنرجو در لحظه‌ی ساخت حساب: فارغ‌التحصیل → بدون تقویم کلاس.
  const graduated = role === 'student' ? !!body.graduated : false;

  const account = await prisma.user.upsert({
    where: { phone: accountPhone },
    update: { displayName, username, passwordHash, passwordPlain: null, active: true, nationalId: req.nationalId, birthDate: req.birthDate, branch: req.branch, role, graduated },
    create: { phone: accountPhone, displayName, username, passwordHash, passwordPlain: null, nationalId: req.nationalId, birthDate: req.birthDate, branch: req.branch, role, graduated },
  });

  await prisma.signupRequest.update({
    where: { id },
    data: { status: 'approved', adminNote: note, username, userId: account.id },
  });

  // رمز فقط همین یک‌بار در پاسخ برمی‌گردد تا مدیر آن را برای کاربر بفرستد؛ در
  // دیتابیس تنها هش نگه داشته می‌شود و بعداً از هیچ مسیری قابل خواندن نیست.
  return Response.json({ ok: true, status: 'approved', username, password });
}

// حذفِ یک درخواستِ ثبت‌نام (برای پاک‌کردنِ درخواست‌های ردشده و شلوغ‌نشدنِ صفحه).
export async function DELETE(request, { params }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  const { id } = await params;
  const req = await prisma.signupRequest.findUnique({ where: { id } });
  if (!req) return Response.json({ ok: false, error: 'درخواست یافت نشد.' }, { status: 404 });

  await prisma.signupRequest.delete({ where: { id } });
  await removeLocalUploads([req.idCardImage]);
  return Response.json({ ok: true });
}
