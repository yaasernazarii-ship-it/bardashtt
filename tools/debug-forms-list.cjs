const { PrismaClient } = require('@prisma/client');
const { createHash, randomBytes } = require('crypto');
const https = require('https');

const prisma = new PrismaClient();

function get(path, token) {
  return new Promise((resolve) => {
    const req = https.request({
      hostname: 'www.bardashtt.com', path, method: 'GET',
      headers: { Cookie: `bsid=${token}`, Accept: 'application/json' },
    }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', (e) => resolve({ status: 'ERR', body: e.message }));
    req.end();
  });
}

(async () => {
  const user = await prisma.user.findFirst({ where: { role: 'admin', active: true }, select: { id: true } });
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex');
  await prisma.session.create({ data: { tokenHash, userId: user.id, expiresAt: new Date(Date.now() + 3600_000), userAgent: 'dbg' } });

  const r = await get('/api/admin/forms', token);
  console.log('LIST', r.status);
  console.log(r.body.slice(0, 800));

  await prisma.session.deleteMany({ where: { tokenHash } });
  await prisma.$disconnect();
})();
