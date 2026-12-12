// آزمون ارسال با شناسهٔ عددی کانال، و پاک‌کردن پیام در صورت موفقیت.
const fs = require('fs');

function loadEnv(path) {
  const env = {};
  for (const line of fs.readFileSync(path, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    env[m[1]] = v;
  }
  return env;
}

const env = loadEnv('/var/www/bardasht-nextjs/.env');
const token = env.BALE_BOT_TOKEN;
const numericId = '5341988461';

(async () => {
  const member = await (await fetch(`https://tapi.bale.ai/bot${token}/getChatMember?chat_id=${numericId}&user_id=552353360`)).json().catch(() => ({}));
  console.log('getChatMember(numeric):', member.ok === true ? member.result.status : member.description);

  const res = await fetch(`https://tapi.bale.ai/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: numericId, text: 'آزمون اتصال کانال — به‌زودی پاک می‌شود.' }),
  });
  const j = await res.json().catch(() => ({}));
  console.log('sendMessage(numeric):', j.ok === true, j.ok ? `message_id=${j.result.message_id}` : `error=${j.description || res.status}`);

  if (j.ok) {
    const del = await (await fetch(`https://tapi.bale.ai/bot${token}/deleteMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: numericId, message_id: j.result.message_id }),
    })).json().catch(() => ({}));
    console.log('deleteMessage:', del.ok === true ? 'deleted' : `error=${del.description}`);
  }
})();
