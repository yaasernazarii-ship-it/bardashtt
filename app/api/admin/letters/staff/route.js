import { lettersGuard, prisma } from '@/lib/lettersServer';
import { canUsePermission } from '@/lib/staffPermissions';

export const runtime = 'nodejs';

// فهرست کارکنان برای انتخابگرهای گیرنده، امضاکننده، ارجاع و گردش کار:
// همهٔ مدیران/ادیتورهای فعال + همکارانی که مجوز نامه‌نگاری دارند.
export async function GET() {
  const g = await lettersGuard();
  if (g.error) return g.error;

  const users = await prisma.user.findMany({
    where: { active: true, role: { in: ['admin', 'editor'] } },
    orderBy: [{ displayName: 'asc' }, { username: 'asc' }],
    select: { id: true, displayName: true, username: true, phone: true, role: true, staffTitle: true, staffPermissions: true },
  });

  const items = users
    .filter((u) => u.role === 'admin' || canUsePermission(u, 'letters'))
    .map((u) => ({
      id: u.id,
      name: u.displayName || u.username || u.phone || 'کاربر',
      username: u.username || '',
      phone: u.phone || '',
      role: u.role,
      title: u.staffTitle || '',
    }));

  return Response.json({ ok: true, items });
}
