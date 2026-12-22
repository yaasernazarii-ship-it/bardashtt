// جست‌وجوی مدل‌های موجود برای یافتن معادل نامعتبرِ پیکربندی‌شده.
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
const key = env.GAPGPT_API_KEY;

(async () => {
  const res = await fetch('https://api.gapapi.com/v1/models', { headers: { Authorization: `Bearer ${key}` } });
  const j = await res.json();
  const ids = (j.data || []).map((m) => m.id);
  console.log('luna matches:', ids.filter((id) => /luna/i.test(id)).join(', ') || 'none');
  console.log('gpt-5 matches:', ids.filter((id) => /^gpt-5/i.test(id)).join(', ') || 'none');
  console.log('cheap gpt-4 matches:', ids.filter((id) => /^gpt-4/.test(id)).join(', ') || 'none');
  console.log('gemini flash:', ids.filter((id) => /gemini.*flash/i.test(id)).slice(0, 8).join(', ') || 'none');
})();
