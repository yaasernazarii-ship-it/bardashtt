#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""رندر نمونهٔ بصری BARDASHT PLAY به PNG، بدون مرورگر."""
import os
from PIL import Image, ImageDraw, ImageFont

S = 2  # مقیاس برای خوانایی
W = 420  # عرض منطقی

FONT_DIR = "/usr/share/fonts/truetype/vazirmatn"
F = {
    "reg": f"{FONT_DIR}/Vazirmatn-Regular.ttf",
    "med": f"{FONT_DIR}/Vazirmatn-Medium.ttf",
    "semi": f"{FONT_DIR}/Vazirmatn-SemiBold.ttf",
    "bold": f"{FONT_DIR}/Vazirmatn-Bold.ttf",
    "xbold": f"{FONT_DIR}/Vazirmatn-ExtraBold.ttf",
    "black": f"{FONT_DIR}/Vazirmatn-Black.ttf",
}

BG = (18, 18, 18)
BG2 = (28, 28, 28)
BG3 = (36, 36, 36)
LINE = (44, 44, 42)
CREAM = (237, 230, 214)
DIM = (154, 149, 139)
GOLD = (201, 162, 39)
RED = (122, 31, 31)


def font(style, size):
    return ImageFont.truetype(F[style], int(size * S))


class Canvas:
    def __init__(self, height):
        self.h = height
        self.img = Image.new("RGB", (W * S, height * S), BG)
        self.d = ImageDraw.Draw(self.img)

    def rect(self, x, y, w, h, fill=None, outline=None, radius=0, width=1):
        box = [x * S, y * S, (x + w) * S, (y + h) * S]
        if radius:
            self.d.rounded_rectangle(box, radius=radius * S, fill=fill,
                                     outline=outline, width=int(width * S))
        else:
            self.d.rectangle(box, fill=fill, outline=outline, width=int(width * S))

    def line(self, x1, y1, x2, y2, fill=LINE, width=1):
        self.d.line([x1 * S, y1 * S, x2 * S, y2 * S], fill=fill, width=int(width * S))

    def text(self, x, y, s, style="reg", size=14, fill=CREAM, align="right"):
        """x = لبهٔ راست در حالت rtl."""
        f = font(style, size)
        anchor = {"right": "ra", "left": "la", "center": "ma"}[align]
        self.d.text((x * S, y * S), s, font=f, fill=fill,
                    direction="rtl", language="fa", anchor=anchor)
        return f

    def wrap(self, s, style, size, max_w):
        f = font(style, size)
        words = s.split()
        lines, cur = [], ""
        for w in words:
            cand = (cur + " " + w).strip()
            if f.getlength(cand) <= max_w * S:
                cur = cand
            else:
                if cur:
                    lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
        return lines

    def para(self, x, y, s, style="reg", size=14, fill=CREAM,
             max_w=380, lh=1.85, align="right"):
        """x = لبهٔ راست. ارتفاع مصرف‌شده را برمی‌گرداند."""
        lines = self.wrap(s, style, size, max_w)
        step = size * lh
        for i, ln in enumerate(lines):
            self.text(x, y + i * step, ln, style, size, fill, align)
        return len(lines) * step

    def crop(self, h):
        self.img = self.img.crop((0, 0, W * S, int(h * S)))
        return self

    def save(self, path):
        self.img.save(path, optimize=True)
        return path


def build_main():
    c = Canvas(900)
    # نوار بالا
    c.text(W - 20, 16, "خانه برداشت", "bold", 13)
    c.rect(20, 12, 62, 26, outline=LINE, radius=13)
    c.text(51, 17, "ورود", "reg", 11, DIM, "center")
    c.line(0, 52, W, 52)

    # تصویر هدر
    hero = Image.open("/project/outputs/assets/image-0ab8c528.jpg").convert("RGB")
    hh = 210
    ratio = hero.width / hero.height
    new_w = int(hh * S * ratio)
    hero = hero.resize((new_w, hh * S), Image.LANCZOS)
    left = (hero.width - W * S) // 2
    hero = hero.crop((left, 0, left + W * S, hh * S))
    # گرادیان پایین
    grad = Image.new("RGB", hero.size, BG)
    mask = Image.new("L", hero.size, 0)
    md = ImageDraw.Draw(mask)
    for yy in range(hero.height):
        t = yy / hero.height
        md.line([(0, yy), (hero.width, yy)], fill=int(255 * max(0.0, (t - 0.35) / 0.65) ** 0.8))
    hero = Image.composite(grad, hero, mask)
    c.img.paste(hero, (0, 52 * S))

    y = 52 + hh - 66
    c.text(W - 22, y, "BARDASHT PLAY", "bold", 10, GOLD)
    y += 20
    c.text(W - 22, y, "آیا تو استعداد بازیگری داری؟", "xbold", 25)
    y += 44
    y += c.para(W - 22, y, "سه صحنه. پانزده تصمیم. حدود ده دقیقه.", "reg", 14, DIM, 376)
    y += 14

    # دکمه
    c.rect(22, y, W - 44, 50, fill=GOLD, radius=10)
    c.text(W - 22 - (W - 44) / 2, y + 14, "شروع بازی", "bold", 15, (18, 18, 18), "center")
    y += 60
    c.text(W / 2, y, "بدون ثبت‌نام · گزارش رایگان", "reg", 11.5, DIM, "center")
    y += 34
    c.line(0, y, W, y)

    # سه صحنه
    y += 22
    c.text(W - 22, y, "سه صحنه", "bold", 16)
    y += 34

    scenes = [
        ("۰۱", "نوبت توست", "اتاق انتظار کستینگ · آسان · ۳ دقیقه · ۵ لحظه"),
        ("۰۲", "ساعت سه و ده دقیقه", "آشپزخانه، شب قبل از عمل · متوسط · ۴ دقیقه · ۵ لحظه"),
        ("۰۳", "برداشت آخر", "پشت صحنه، برداشت ششم · سخت · ۴ دقیقه · ۵ لحظه"),
    ]
    for num, name, meta in scenes:
        c.rect(22, y, W - 44, 82, fill=BG2, outline=LINE, radius=12)
        c.text(W - 38, y + 13, num, "bold", 11, GOLD)
        c.text(W - 38, y + 30, name, "bold", 14.5)
        c.text(W - 38, y + 54, meta, "reg", 11, DIM)
        y += 92

    # محدودیت‌ها
    y += 6
    c.rect(22, y, W - 44, 96, outline=(90, 42, 42), radius=12)
    c.text(W - 38, y + 14, "این تجربه چه چیزی را نمی‌بیند", "bold", 12.5)
    c.text(W - 38, y + 40, "صدا، بدن، نگاه به دوربین و حضور فیزیکی", "reg", 11.5, DIM)
    c.text(W - 38, y + 62, "توانایی حفظ متن و کار گروهی", "reg", 11.5, DIM)

    c.crop(y + 118).save("/project/BARDASHT-PLAY-فاز-۱/preview/01-main.png")


def build_game():
    c = Canvas(700)
    # دکمهٔ بستن
    c.line(W - 30, 18, W - 20, 28, DIM, 1.6)
    c.line(W - 20, 18, W - 30, 28, DIM, 1.6)
    # نوار پیشرفت: راست به چپ
    dots_y = 22
    for i in range(5):
        cx = W - 56 - i * 14
        col = GOLD if i == 0 else (60, 60, 56)
        c.d.ellipse([cx * S, dots_y * S, (cx + 7) * S, (dots_y + 7) * S], fill=col)
    c.line(0, 48, W, 48)

    y = 66
    c.text(W - 20, y, "صحنهٔ دوم · لحظهٔ ۱ از ۵", "reg", 10.5, DIM)
    y += 28
    y += c.para(W - 20, y,
                "آشپزخانهٔ خانهٔ مادر. نور بالای گاز تنها نور روشن است. روی میز، کیف مدارک مادر باز مانده؛ "
                "یک برگهٔ پذیرش بیمارستان بیرون افتاده. یخچال صدا می‌دهد. ساعت دیواری سه و ده دقیقه است.",
                "reg", 15.5, CREAM, 380, 2.0)
    y += 8
    c.line(22, y, W - 22, y)
    y += 14
    y += c.para(W - 20, y,
                "فرزند بزرگ خانواده‌ای. مادر فردا صبح عمل قلب دارد و از عصر در بیمارستان است. "
                "برادر کوچک‌ات بعد از دو سال، همین حالا، بدون خبر، با کوله پشت در آمده.",
                "reg", 12.5, DIM, 380, 1.9)

    # ماشه
    y += 22
    trig_h = 74
    c.rect(W - 18, y, 2.5, trig_h, fill=GOLD)
    y += c.para(W - 30, y,
                "در آشپزخانه باز می‌شود. برادرت با کوله می‌ایستد: «سلام. دیدم چراغ روشنه.»",
                "reg", 15.5, CREAM, 350, 1.9)
    y += 24

    opts = [
        ("الف", "چای می‌ریزم و می‌گذارم جلویش، بی‌آنکه بپرسم", False),
        ("ب", "«دیر کردی.»", False),
        ("ج", "بی‌آنکه نگاهش کنم، ظرف‌ها را می‌شویم", False),
        ("س", "سکوت — دستم روی شیر آب، بی‌حرکت", True),
    ]
    for key, label, silence in opts:
        h = 54
        c.rect(20, y, W - 40, h, fill=(26, 26, 26), outline=LINE, radius=10)
        c.text(W - 34, y + 17, key, "bold", 13, GOLD)
        c.text(W - 58, y + 17, label, "reg", 13, CREAM if not silence else DIM)
        y += h + 9

    # تایمر
    y += 18
    c.rect(22, y, W - 44, 2, fill=(40, 40, 38), radius=2)
    c.rect(22 + (W - 44) * 0.38, y, (W - 44) * 0.62, 2, fill=GOLD, radius=2)
    c.text(W - 22, y + 10, "۲۸ ثانیه", "reg", 10.5, DIM)

    c.crop(y + 58).save("/project/BARDASHT-PLAY-فاز-۱/preview/02-game.png")


def build_feedback():
    c = Canvas(440)
    c.line(W - 30, 18, W - 20, 28, DIM, 1.6)
    c.line(W - 20, 18, W - 30, 28, DIM, 1.6)
    for i in range(5):
        cx = W - 56 - i * 14
        c.d.ellipse([cx * S, 22 * S, (cx + 7) * S, 29 * S],
                    fill=GOLD if i == 0 else (60, 60, 56))
    c.line(0, 48, W, 48)

    y = 70
    c.text(W - 20, y, "صحنهٔ دوم · لحظهٔ ۱ از ۵", "reg", 10.5, DIM)
    y += 30

    c.rect(20, y, W - 40, 54, fill=(31, 26, 14), outline=GOLD, radius=10)
    c.text(W - 34, y + 17, "ب", "bold", 13, GOLD)
    c.text(W - 58, y + 17, "«دیر کردی.»", "reg", 13, CREAM)
    y += 74

    # واکنش
    c.rect(W - 18, y, 2.5, 96, fill=GOLD)
    c.para(W - 30, y,
           "«دیر کردی.» کوله را برنمی‌دارد، ولی شانه‌هایش بالا می‌آید. "
           "«دو سال، و اولین جمله‌ات این است.»",
           "reg", 15, CREAM, 350, 2.0)

    y += 130
    c.rect(22, y, W - 44, 50, fill=GOLD, radius=10)
    c.text(W / 2, y + 14, "ادامه", "bold", 14.5, (18, 18, 18), "center")

    c.crop(y + 74).save("/project/BARDASHT-PLAY-فاز-۱/preview/03-feedback.png")


def build_station():
    c = Canvas(620)
    y = 60
    c.text(W / 2, y, "صحنهٔ اول تمام شد", "bold", 19, CREAM, "center")
    y += 62
    c.text(W / 2, y, "۶۹", "black", 64, GOLD, "center")
    y += 86
    c.text(W / 2, y, "از ۱۰۰", "reg", 11.5, DIM, "center")
    y += 40
    c.text(W / 2, y, "صحنه‌ساز", "bold", 16, CREAM, "center")
    y += 32
    y += c.para(W / 2, y, "«در چند لحظه صحنه را در دست گرفتی؛ در چند لحظه واگذار کردی.»",
                "reg", 12.5, DIM, 340, 1.9, "center")

    y += 26
    c.line(50, y, W - 50, y)
    y += 26

    c.text(W - 30, y, "قوی‌ترین محور: گوش‌دادن — ۸۶", "med", 12.5, CREAM)
    y += 30
    y += c.para(W - 30, y,
                "آنچه دیدم: اتاق را خواندی. وقتی کارگردان گفت متن عوض شده، از صحنه خواستی راه بدهد، "
                "نه اینکه خودت راه بسازی.",
                "reg", 12.5, DIM, 360, 1.95)

    y += 24
    c.line(50, y, W - 50, y)
    y += 34

    c.rect(22, y, W - 44, 50, fill=GOLD, radius=10)
    c.text(W / 2, y + 14, "صحنهٔ بعد", "bold", 14.5, (18, 18, 18), "center")
    y += 62
    c.text(W / 2, y, "همین‌جا نتیجه را ببین", "reg", 11.5, DIM, "center")

    c.crop(y + 40).save("/project/BARDASHT-PLAY-فاز-۱/preview/04-station.png")


def build_report_top():
    c = Canvas(660)
    y = 40
    c.text(W - 22, y, "گزارش اجرای تو", "reg", 12.5, DIM)
    y += 40

    # حلقه
    cx, cy, r = W / 2, y + 88, 82
    box = [(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S]
    c.d.arc(box, start=-90, end=162, fill=GOLD, width=int(8 * S))
    c.d.arc(box, start=162, end=270, fill=(46, 46, 44), width=int(8 * S))
    c.text(cx, cy - 30, "۷۰", "black", 40, CREAM, "center")
    c.text(cx, cy + 22, "از ۱۰۰", "reg", 10.5, DIM, "center")

    y = cy + r + 34
    c.text(W / 2, y, "صحنه‌ساز", "bold", 16, CREAM, "center")
    y += 30
    y += c.para(W / 2, y, "«در چند لحظه صحنه را در دست گرفتی؛ در چند لحظه واگذار کردی.»",
                "reg", 12, DIM, 340, 1.9, "center")
    y += 18
    c.text(W / 2, y, "سه صحنه · ۱۵ لحظه · ۱ سکوت آگاهانه", "reg", 10.5, DIM, "center")

    y += 34
    c.line(0, y, W, y)
    y += 22
    c.text(W - 22, y, "پنج محور", "bold", 15)
    y += 34

    axes = [("گوش‌دادن", 87), ("درک موقعیت", 77), ("کنش‌گری", 75),
            ("کنترل و ریتم", 61), ("تصویرسازی", 51)]
    for i, (name, val) in enumerate(axes):
        c.text(W - 22, y, name, "reg", 12.5, CREAM)
        c.text(22, y, str(val).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")),
               "bold", 12.5, GOLD if i == 0 else CREAM, "left")
        y += 22
        c.rect(22, y, W - 44, 6, fill=(32, 32, 30), radius=3)
        bw = (W - 44) * val / 100
        c.rect(W - 22 - bw, y, bw, 6,
               fill=GOLD if i == 0 else (120, 116, 108), radius=3)
        y += 24

    c.crop(y + 22).save("/project/BARDASHT-PLAY-فاز-۱/preview/05-report-top.png")


def build_report_bottom():
    c = Canvas(2000)
    y = 40
    c.text(W - 22, y, "سه صحنه", "bold", 15)
    y += 34

    scn = [
        ("نوبت توست", "۶۹", "اتاق را خواندی، ولی وقتی متن عوض شد، از صحنه خواستی راه بدهد."),
        ("ساعت سه و ده دقیقه", "۷۲", "به برادرت گوش دادی و خبر را گفتی؛ اما یک جا با شتاب، در را بستی."),
        ("برداشت آخر", "۷۰", "جملهٔ نیمه‌کارهٔ طرف مقابل را نجات دادی؛ در دو لحظه، جهت کارگردان را کنار گذاشتی."),
    ]
    for name, score, desc in scn:
        c.text(W - 22, y, name, "bold", 13)
        c.text(22, y, score, "bold", 13, GOLD, "left")
        y += 24
        y += c.para(W - 22, y, desc, "reg", 11.5, DIM, 356, 1.85)
        y += 14
        c.line(22, y, W - 22, y)
        y += 14

    y += 10
    c.text(W - 22, y, "دو نقطهٔ قوت", "bold", 15)
    y += 32

    c.text(W - 22, y, "۰۱", "bold", 10, GOLD)
    y += 16
    c.text(W - 22, y, "نجات دادن جملهٔ نیمه‌کاره", "bold", 13)
    y += 24
    y += c.para(W - 22, y,
                "در «برداشت آخر»، لحظهٔ چهارم، بازیگر مقابل جمله‌اش را رها کرد و تو ادامه دادی، "
                "انگار جمله کامل بود. بازیگر مقابلت رنگ باخت و برگشت به صحنه؛ تو این را ساختی، نه کارگردان.",
                "reg", 11.5, DIM, 360, 1.9)
    y += 18
    c.text(W - 22, y, "۰۲", "bold", 10, GOLD)
    y += 16
    c.text(W - 22, y, "پاسخ به حضور، بدون سؤال", "bold", 13)
    y += 24
    y += c.para(W - 22, y,
                "در «ساعت سه و ده دقیقه»، لحظهٔ اول، بی‌آنکه بپرسی چرا آمده، چای ریختی و گذاشتی جلویش.",
                "reg", 11.5, DIM, 360, 1.9)

    y += 26
    c.text(W - 22, y, "یک زمینهٔ تمرین", "bold", 15)
    y += 32
    c.text(W - 22, y, "۰۱", "bold", 10, GOLD)
    y += 16
    c.text(W - 22, y, "ساختن چیزی که در متن نیست", "bold", 13)
    y += 24
    y += c.para(W - 22, y,
                "تصویرسازی پایین‌ترین محور تو بود: ۵۱. در «نوبت توست»، وقتی کارگردان گفت متن عوض شد، "
                "پرسیدی «می‌شود اول متن را ببینم؟».",
                "reg", 11.5, DIM, 360, 1.9)
    y += 12

    drill = ("تمرین: پیش از هر صحنه، یک چیز بساز که روی کاغذ نیست — یک بو، یک شیء در جیب، "
             "یک خاطرهٔ دو جمله‌ای. بعد ببین آن چیز، انتخاب اولت را عوض می‌کند یا نه.")
    lines = c.wrap(drill, "reg", 11.5, 330)
    box_h = len(lines) * 21 + 24
    c.rect(22, y, W - 44, box_h, fill=BG2, radius=10)
    yy = y + 12
    for ln in lines:
        c.text(W - 38, yy, ln, "reg", 11.5, CREAM)
        yy += 21
    y += box_h + 24

    # پیشنهاد مسیر
    c.rect(22, y, W - 44, 138, outline=(120, 98, 30), radius=12)
    c.text(W - 38, y + 14, "دورهٔ مقدماتی ۰۱ — رایگان", "bold", 13, GOLD)
    c.para(W - 38, y + 40,
           "گوش‌دادن و خواندن موقعیت را داری؛ چیزی که باید ساخته شود، تصویرسازی و ریتم است. "
           "مقدماتی دقیقاً روی همین دو کار می‌کند.",
           "reg", 11, DIM, 330, 1.8)
    c.rect(W - 190, y + 100, 152, 28, fill=GOLD, radius=8)
    c.text(W - 114, y + 106, "دوره‌ها", "bold", 11, (18, 18, 18), "center")
    y += 158

    # محدودیت‌ها
    c.rect(22, y, W - 44, 126, outline=(90, 42, 42), radius=12)
    c.text(W - 38, y + 13, "این گزارش چه چیزی را نمی‌گوید", "bold", 12)
    lim = [
        "تجربهٔ متنی است؛ صدا، بدن و نگاه سنجیده نمی‌شود.",
        "آزمون علمی یا روان‌شناختی نیست.",
        "آیندهٔ حرفه‌ای کسی را پیش‌بینی نمی‌کند.",
        "«صحنه‌ساز» سبک تصمیم توست، نه داوری دربارهٔ تو.",
    ]
    yy = y + 40
    for ln in lim:
        c.text(W - 38, yy, "• " + ln, "reg", 10.5, DIM)
        yy += 21
    y += 146

    # رضایت
    c.line(0, y, W, y)
    y += 20
    c.text(W - 22, y, "اگر خواستی، گزارش را نگه داریم", "bold", 13)
    y += 24
    y += c.para(W - 22, y,
                "گزارش همین حالا برایت باز است. اگر بخواهی، لینکش را پیامک می‌کنیم یا در حسابت ذخیره می‌کنیم.",
                "reg", 11, DIM, 356, 1.85)
    y += 16

    for label in ["لینک گزارش را برایم پیامک کن", "در حسابم ذخیره کن",
                  "دربارهٔ دوره‌ها با من تماس بگیرند"]:
        c.rect(W - 30, y + 3, 12, 12, outline=(110, 106, 98), radius=3)
        c.text(W - 38, y, label, "reg", 11.5, CREAM)
        y += 24

    y += 6
    c.line(22, y, W - 22, y)
    y += 14
    c.rect(W - 30, y + 3, 12, 12, outline=(110, 106, 98), radius=3)
    c.text(W - 38, y, "اجازه می‌دهم پیام تبلیغاتی بگیرم — اختیاری", "reg", 11, DIM)
    y += 34

    c.img = c.img.crop((0, 0, W * S, int((y + 24) * S)))
    c.save("/project/BARDASHT-PLAY-فاز-۱/preview/06-report-bottom.png")


if __name__ == "__main__":
    os.makedirs("/project/BARDASHT-PLAY-فاز-۱/preview", exist_ok=True)
    build_main()
    build_game()
    build_feedback()
    build_station()
    build_report_top()
    build_report_bottom()
    for n in sorted(os.listdir("/project/BARDASHT-PLAY-فاز-۱/preview")):
        p = os.path.join("/project/BARDASHT-PLAY-فاز-۱/preview", n)
        if n.endswith(".png"):
            im = Image.open(p)
            print(f"{n}: {im.width}×{im.height}  {os.path.getsize(p)//1024}KB")
