const { PrismaClient } = require('@prisma/client');
const { createHash, randomBytes } = require('crypto');

const prisma = new PrismaClient();

(async () => {
  const user = await prisma.user.findFirst({ where: { role: 'admin', active: true }, select: { id: true, username: true, role: true } });
  if (!user) { console.log('NO ADMIN'); process.exit(0); }
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex');
  await prisma.session.create({
    data: { tokenHash, userId: user.id, expiresAt: new Date(Date.now() + 3600_000), userAgent: 'debug-probe' },
  });
  const form = await prisma.form.findUnique({ where: { slug: 'course-registration' }, select: { id: true } });
  console.log(JSON.stringify({ token, formId: form.id, admin: user.username }));
  await prisma.$disconnect();
})();
