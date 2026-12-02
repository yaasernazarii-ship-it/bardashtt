path = '/etc/nginx/sites-enabled/bardasht'
src = open(path, encoding='utf-8').read()

old_if = '    if ($host != "www.bardashtt.com") { return 301 https://www.bardashtt.com$request_uri; }'
new_if = '''    # دامنهٔ bardashtt.ir نسخهٔ پشتیبان است و خودِ سایت را سرو می‌کند تا اگر دامنهٔ
    # اصلی در دسترس نبود، بازدیدکننده از راه دیگری وارد شود. فقط دامنهٔ بدون www و
    # میزبان تأیید گوگل به نسخهٔ اصلی منتقل می‌شوند؛ canonical همهٔ صفحه‌ها هم
    # www.bardashtt.com است تا گوگل دو نسخهٔ تکراری نبیند.
    if ($host ~ ^(bardashtt\\.com|bardashtt\\.ir\\.bardashtt\\.com)$) {
        return 301 https://www.bardashtt.com$request_uri;
    }'''

if src.count(old_if) != 1:
    raise SystemExit(f'if-rule count={src.count(old_if)}')
src = src.replace(old_if, new_if)

# ریدایرکت HTTP: هر میزبان به نسخهٔ HTTPS خودش برود، نه همه به .com.
old_80 = '''server {
    listen 80;
    listen [::]:80;
    server_name bardashtt.com www.bardashtt.com bardashtt.ir www.bardashtt.ir bardashtt.ir.bardashtt.com;
    return 301 https://www.bardashtt.com$request_uri;
}'''
new_80 = '''server {
    listen 80;
    listen [::]:80;
    server_name bardashtt.com www.bardashtt.com bardashtt.ir www.bardashtt.ir bardashtt.ir.bardashtt.com;

    # هر میزبان روی HTTPS خودش می‌ماند تا دامنهٔ پشتیبان هم قابل استفاده بماند؛
    # فقط دامنهٔ بدون www به نسخهٔ www همان دامنه می‌رود.
    if ($host = bardashtt.com) { return 301 https://www.bardashtt.com$request_uri; }
    return 301 https://$host$request_uri;
}'''

if src.count(old_80) != 1:
    raise SystemExit(f'port80 block count={src.count(old_80)}')
src = src.replace(old_80, new_80)

open(path, 'w', encoding='utf-8').write(src)
print('patched dual domain')
