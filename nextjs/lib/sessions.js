// پسوند `.js` عمدی است: همین فایل از اسکریپت کران (node خام، بدون Next) هم خوانده می‌شود.
import { prisma } from './prisma.js';

// نشست‌های فعال و پاک‌سازی منقضی‌ها.
// نشست‌ها با هر بازدید تمدید می‌شوند (۶۰ روز)، ولی رکورد منقضی هیچ‌وقت خودبه‌خود
// پاک نمی‌شد و جدول بی‌پایان رشد می‌کرد؛ پاک‌سازی در کران روزانه اجرا می‌شود.

/** فهرست نشست‌های فعال، تازه‌ترین فعالیت اول. نشست خودِ درخواست‌دهنده با `current` علامت می‌خورد. */
export async function listActiveSessions({ limit = 500, currentTokenHash = null } = {}) {
  const rows = await prisma.session.findMany({
    where: { expiresAt: { gt: new Date() } },
    select: {
      id: true,
      tokenHash: true,
      createdAt: true,
      lastSeenAt: true,
      expiresAt: true,
      userAgent: true,
      ipAddress: true,
      user: { select: { id: true, displayName: true, username: true, phone: true, role: true, active: true } },
    },
    orderBy: { lastSeenAt: 'desc' },
    take: Math.max(1, Math.min(Number(limit) || 500, 2000)),
  });

  // هش توکن هرگز به مرورگر نمی‌رود؛ فقط پاسخ بله/خیر «همین نشست است».
  return rows.map(({ tokenHash, ...session }) => ({
    ...session,
    current: Boolean(currentTokenHash) && tokenHash === currentTokenHash,
  }));
}

/** حذف رکوردهای منقضی. هیچ نشست فعالی دست نمی‌خورد. */
export async function cleanupExpiredSessions() {
  const result = await prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  return result.count;
}
