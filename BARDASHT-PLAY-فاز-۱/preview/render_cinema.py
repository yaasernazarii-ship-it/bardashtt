#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""رندر سینمایی BARDASHT PLAY — بدون کادر فرم، با نور صحنه و قاب تصویر."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

S = 2
W = 420
FONT_DIR = "/usr/share/fonts/truetype/vazirmatn"
F = {
    "reg": f"{FONT_DIR}/Vazirmatn-Regular.ttf",
    "med": f"{FONT_DIR}/Vazirmatn-Medium.ttf",
    "semi": f"{FONT_DIR}/Vazirmatn-SemiBold.ttf",
    "bold": f"{FONT_DIR}/Vazirmatn-Bold.ttf",
    "xbold": f"{FONT_DIR}/Vazirmatn-ExtraBold.ttf",
    "black": f"{FONT_DIR}/Vazirmatn-Black.ttf",
}

BG = (14, 14, 14)
CREAM = (237, 230, 214)
DIM = (150, 145, 135)
FAINT = (104, 100, 92)
GOLD = (201, 162, 39)
GOLD_DIM = (150, 120, 34)


def font(style, size):
    return ImageFont.truetype(F[style], int(round(size * S)))


def scene_frame(w_pt, h_pt, light, cx, cy, radius, intensity):
    """قاب صحنه: استخر نور + وینیت + دانهٔ فیلم."""
    w, h = w_pt * S, h_pt * S
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx, ny = xx / w, yy / h

    d = np.sqrt(((nx - cx) / radius) ** 2 + ((ny - cy) / (radius * 0.85)) ** 2)
    a = np.clip(1 - d, 0, 1) ** 2.3 * intensity

    base = np.full((h, w, 3), BG, dtype=np.float32)
    L = np.array(light, dtype=np.float32)
    img = base * (1 - a[..., None]) + L * a[..., None]

    # وینیت
    dv = np.sqrt(((nx - .5) / .66) ** 2 + ((ny - .5) / .66) ** 2)
    vig = np.clip(dv - .48, 0, 1) ** 1.3
    img *= (1 - .82 * vig[..., None])

    # دانهٔ فیلم
    rng = np.random.default_rng(11)
    img += rng.normal(0, 2.2, (h, w, 1)).astype(np.float32)

    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


class Canvas:
    def __init__(self, height):
        self.img = Image.new("RGB", (W * S, height * S), BG)
        self.d = ImageDraw.Draw(self.img)

    def rect(self, x, y, w, h, fill=None, outline=None, radius=0, width=1):
        box = [x * S, y * S, (x + w) * S, (y + h) * S]
        if radius:
            self.d.rounded_rectangle(box, radius=radius * S, fill=fill, outline=outline, width=int(width * S))
        else:
            self.d.rectangle(box, fill=fill, outline=outline, width=int(width * S))

    def line(self, x1, y1, x2, y2, fill=DIM, width=1):
        self.d.line([x1 * S, y1 * S, x2 * S, y2 * S], fill=fill, width=max(1, int(width * S)))

    def dashed_v(self, x, y, h, fill=GOLD_DIM, seg=4, gap=4, width=1.5):
        cy = y
        while cy < y + h:
            self.line(x, cy, x, min(cy + seg, y + h), fill, width)
            cy += seg + gap

    def text(self, x, y, s, style="reg", size=14, fill=CREAM, align="right"):
        f = font(style, size)
        anchor = {"right": "ra", "left": "la", "center": "ma"}[align]
        self.d.text((x * S, y * S), s, font=f, fill=fill, direction="rtl", language="fa", anchor=anchor)

    def wrap(self, s, style, size, max_w):
        f = font(style, size)
        out, cur = [], ""
        for word in s.split():
            cand = (cur + " " + word).strip()
            if f.getlength(cand) <= max_w * S:
                cur = cand
            else:
                if cur:
                    out.append(cur)
                cur = word
        if cur:
            out.append(cur)
        return out

    def para(self, x, y, s, style="reg", size=14, fill=CREAM, max_w=360, lh=1.9, align="right"):
        lines = self.wrap(s, style, size, max_w)
        step = size * lh
        for i, ln in enumerate(lines):
            self.text(x, y + i * step, ln, style, size, fill, align)
        return len(lines) * step

    def paste_frame(self, x, y, w, h, light, cx, cy, radius, intensity):
        self.img.paste(scene_frame(w, h, light, cx, cy, radius, intensity), (int(x * S), int(y * S)))

    def crop(self, h):
        self.img = self.img.crop((0, 0, W * S, int(h * S)))
        return self

    def save(self, path):
        self.img.save(path, optimize=True)


def topbar(c, right_text):
    # بستن
    c.line(W - 30, 17, W - 20, 27, (120, 116, 108), 1.4)
    c.line(W - 20, 17, W - 30, 27, (120, 116, 108), 1.4)
    c.text(24, 18, right_text, "reg", 9.5, FAINT, "left")


def progress(c, y, total=15, done=0):
    """نوار فیلم: ۱۵ خانهٔ نازک، خانه‌های گذشته روشن‌تر."""
    x0 = W - 24
    for i in range(total):
        x = x0 - i * 6.4
        col = GOLD if i < done else (52, 52, 48)
        c.rect(x - 3.6, y, 3.6, 2.4, fill=col)


# ───────────────────────────── ۱. صفحهٔ اصلی ─────────────────────────────

def build_main():
    c = Canvas(900)

    c.text(W - 22, 15, "خانه برداشت", "bold", 12.5)
    c.line(22, 44, W - 22, 44, (44, 44, 42))

    hero = Image.open("/project/outputs/assets/image-0ab8c528.jpg").convert("RGB")
    hh = 236
    hero = hero.resize((int(hh * S * hero.width / hero.height), hh * S), Image.LANCZOS)
    left = (hero.width - W * S) // 2
    hero = hero.crop((left, 0, left + W * S, hh * S))

    arr = np.asarray(hero).astype(np.float32)
    yy = np.linspace(0, 1, arr.shape[0])[:, None, None]
    fade = np.clip((yy - 0.30) / 0.70, 0, 1) ** 1.35
    arr = arr * (1 - fade) + np.array(BG, dtype=np.float32) * fade
    hero = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    c.img.paste(hero, (0, 46 * S))

    y = 46 + hh - 96
    c.text(W - 24, y, "BARDASHT PLAY", "bold", 9.5, GOLD)
    y += 22
    c.text(W - 24, y, "آیا تو استعداد", "xbold", 27)
    y += 38
    c.text(W - 24, y, "بازیگری داری؟", "xbold", 27)
    y += 52
    c.text(W - 24, y, "سه صحنه. پانزده تصمیم. حدود ده دقیقه.", "reg", 12.5, (176, 170, 159))
    y += 46

    c.rect(24, y, W - 48, 48, fill=GOLD, radius=4)
    c.text(W / 2, y + 13, "شروع بازی", "bold", 14.5, (18, 18, 18), "center")
    y += 58
    c.text(W / 2, y, "بدون ثبت‌نام  ·  گزارش رایگان", "reg", 10.5, FAINT, "center")

    # سه صحنه — فهرست سینمایی، بدون کادر
    y += 44
    c.line(24, y, W - 24, y, (44, 44, 42))
    y += 26
    c.text(W - 24, y, "سه صحنه", "semi", 11, FAINT)
    y += 52

    scenes = [
        ("۰۱", "نوبت توست", "اتاق انتظار کستینگ", "آسان · ۳ دقیقه"),
        ("۰۲", "ساعت سه و ده دقیقه", "آشپزخانه، شب قبل از عمل", "متوسط · ۴ دقیقه"),
        ("۰۳", "برداشت آخر", "پشت صحنه، برداشت ششم", "سخت · ۴ دقیقه"),
    ]
    for num, name, place, meta in scenes:
        c.text(W - 24, y - 4, num, "black", 28, (52, 52, 48))
        c.text(W - 78, y + 4, name, "semi", 16)
        y += 30
        c.text(W - 78, y, place, "reg", 11.5, (138, 133, 124))
        y += 20
        c.text(W - 78, y, meta, "reg", 10, FAINT)
        y += 28
        c.line(78, y, W - 24, y, (38, 38, 36))
        y += 18

    # محدودیت — بدون کادر
    y += 10
    c.rect(W - 26, y, 2, 62, fill=(92, 42, 42))
    y += 2
    c.text(W - 38, y, "این تجربه چه چیزی را نمی‌بیند", "med", 11, (168, 132, 132))
    y += 22
    c.text(W - 38, y, "صدا، بدن، نگاه به دوربین و حضور فیزیکی", "reg", 10.5, FAINT)
    y += 19
    c.text(W - 38, y, "توانایی حفظ متن و کار گروهی", "reg", 10.5, FAINT)

    c.crop(y + 44).save("/project/BARDASHT-PLAY-فاز-۱/preview/01-main.png")


# ───────────────────────────── ۲. صفحهٔ بازی ─────────────────────────────

def build_game():
    c = Canvas(900)
    topbar(c, "صحنهٔ ۲ از ۳")
    progress(c, 32, total=15, done=5)

    # قاب صحنه
    fy, fh = 52, 244
    c.paste_frame(0, fy, W, fh, (255, 168, 78), 0.30, 0.26, 0.95, 0.62)

    # شمارهٔ صحنه، محو
    c.text(W - 26, fy + 10, "۰۲", "black", 46, (58, 48, 34))

    # زیرنویس صحنه
    cap = ("آشپزخانهٔ خانهٔ مادر. نور بالای گاز تنها نور روشن است. "
           "روی میز، کیف مدارک مادر باز مانده؛ یک برگهٔ پذیرش بیمارستان بیرون افتاده. "
           "ساعت دیواری سه و ده دقیقه است.")
    lines = c.wrap(cap, "reg", 11.5, 300)
    cap_h = len(lines) * 22
    cy = fy + fh - cap_h - 22
    for i, ln in enumerate(lines):
        c.text(W / 2, cy + i * 22, ln, "reg", 11.5, (214, 206, 192), "center")

    c.line(0, fy + fh, W, fy + fh, (46, 46, 43))

    y = fy + fh + 22

    # بریف نقش — مثل یادداشت کارگردان
    c.text(W - 24, y, "بریف نقش", "semi", 9, GOLD_DIM)
    y += 16
    y += c.para(W - 24, y, "فرزند بزرگ خانواده‌ای. مادر فردا صبح عمل قلب دارد. "
                           "برادر کوچک‌ات بعد از دو سال، همین حالا، با کوله پشت در آمده.",
                "reg", 11.5, (150, 145, 135), 340, 1.85)

    y += 22
    c.line(24, y, W - 24, y, (40, 40, 38))
    y += 20

    # لحظه — دیالوگ با نام گوینده
    c.text(W - 24, y, "برادر", "semi", 9.5, GOLD_DIM)
    y += 18
    y += c.para(W - 24, y, "«سلام. دیدم چراغ روشنه.»", "med", 16.5, CREAM, 340, 1.7)

    y += 26

    # گزینه‌ها — بدون کادر، مثل انتخاب نمایشی
    opts = [
        ("کنش", "چای می‌ریزم و می‌گذارم جلویش، بی‌آنکه بپرسم", False),
        ("واکنش", "«دیر کردی.»", False),
        ("واکنش", "بی‌آنکه نگاهش کنم، ظرف‌ها را می‌شویم", False),
        ("سکوت", "دستم روی شیر آب، بی‌حرکت", True),
    ]
    for kind, label, silence in opts:
        if silence:
            c.dashed_v(W - 23, y + 1, 14)
            c.text(W - 34, y, kind, "semi", 8.5, FAINT)
            y += 17
            y += c.para(W - 34, y, label, "reg", 14.5, (150, 145, 135), 330, 1.7)
        else:
            c.rect(W - 24, y + 2, 2, 13, fill=GOLD_DIM)
            c.text(W - 34, y, kind, "semi", 8.5, GOLD_DIM)
            y += 17
            y += c.para(W - 34, y, label, "med", 14.5, CREAM, 330, 1.7)
        y += 18

    # تایمر — خط نازک که از راست خالی می‌شود
    y += 6
    c.rect(24, y, W - 48, 1.6, fill=(40, 40, 38))
    c.rect(W - 24 - (W - 48) * 0.62, y, (W - 48) * 0.62, 1.6, fill=GOLD)
    c.text(24, y + 8, "۲۸", "reg", 9.5, FAINT, "left")

    c.crop(y + 34).save("/project/BARDASHT-PLAY-فاز-۱/preview/02-game.png")


# ───────────────────────────── ۳. بازخورد ─────────────────────────────

def build_feedback():
    c = Canvas(700)
    topbar(c, "صحنهٔ ۲ از ۳")
    progress(c, 32, total=15, done=5)

    y = 56
    c.text(W - 24, y, "انتخاب تو", "semi", 9, GOLD_DIM)
    y += 18
    c.text(W - 24, y, "«دیر کردی.»", "med", 14, (170, 164, 152))

    y += 36

    # قاب واکنش
    fy, fh = y, 210
    c.paste_frame(0, fy, W, fh, (255, 168, 78), 0.30, 0.26, 0.95, 0.50)

    react = ("کوله را برنمی‌دارد، ولی شانه‌هایش بالا می‌آید. "
             "«دو سال، و اولین جمله‌ات این است.»")
    lines = c.wrap(react, "reg", 12, 300)
    cy = fy + fh - len(lines) * 23 - 24
    for i, ln in enumerate(lines):
        c.text(W / 2, cy + i * 23, ln, "reg", 12, (218, 210, 196), "center")

    y = fy + fh + 28
    c.rect(24, y, W - 48, 46, fill=GOLD, radius=4)
    c.text(W / 2, y + 12, "ادامه", "bold", 14, (18, 18, 18), "center")

    c.crop(y + 60).save("/project/BARDASHT-PLAY-فاز-۱/preview/03-feedback.png")


if __name__ == "__main__":
    build_main()
    build_game()
    build_feedback()
    for n in ["01-main.png", "02-game.png", "03-feedback.png"]:
        p = f"/project/BARDASHT-PLAY-فاز-۱/preview/{n}"
        im = Image.open(p)
        print(f"{n}: {im.width}×{im.height}  {os.path.getsize(p)//1024}KB")


# ───────────────────────────── ابزارهای مشترک ─────────────────────────────

FA = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")


def fa(n):
    return str(n).translate(FA)


def section_head(c, y, label, rule_w=None):
    """تیتر بخش — خط طلایی کوتاه + برچسب، بدون کادر."""
    c.rect(W - 24, y + 2, 14, 1.6, fill=GOLD_DIM)
    c.text(W - 46, y - 2, label, "semi", 10.5, GOLD_DIM)
    return y + 26


# ───────────────────────────── ۴. ایستگاه پایان صحنه ─────────────────────────────

def build_station():
    c = Canvas(760)

    # قاب محو — آخرین تصویر صحنه
    fy, fh = 0, 190
    c.paste_frame(0, fy, W, fh, (220, 225, 235), 0.62, 0.34, 0.90, 0.40)
    c.text(W - 24, fy + 14, "۰۱", "black", 44, (44, 46, 50))
    c.text(24, fy + 18, "پایان صحنه", "reg", 9, (96, 98, 102), "left")

    # محو شدن قاب به سیاهی
    strip = c.img.crop((0, int((fy + fh - 60) * S), W * S, int((fy + fh) * S)))
    arr = np.asarray(strip).astype(np.float32)
    yy = np.linspace(0, 1, arr.shape[0])[:, None, None]
    arr = arr * (1 - yy ** 1.4) + np.array(BG, dtype=np.float32) * (yy ** 1.4)
    c.img.paste(Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)),
                (0, int((fy + fh - 60) * S)))

    y = fy + fh + 6
    c.text(W / 2, y, "صحنهٔ اول تمام شد", "reg", 10.5, FAINT, "center")
    y += 34

    # شاخص — عدد بزرگ، بدون کادر
    c.text(W / 2, y, fa(69), "black", 66, CREAM, "center")
    y += 82
    c.text(W / 2, y, "از ۱۰۰", "reg", 10, FAINT, "center")
    y += 40

    c.line(W / 2 - 20, y, W / 2 + 20, y, (48, 48, 45))
    y += 30

    # برچسب سبک
    c.text(W / 2, y, "صحنه‌ساز", "semi", 17, GOLD, "center")
    y += 30
    y += c.para(W / 2, y, "«در چند لحظه صحنه را در دست گرفتی؛ در چند لحظه واگذار کردی.»",
                "reg", 12, (166, 160, 149), 330, 1.85, "center")

    y += 34
    c.line(24, y, W - 24, y, (40, 40, 38))
    y += 26

    # قوی‌ترین محور — بدون کادر
    c.text(W - 24, y, "قوی‌ترین محور", "semi", 9, GOLD_DIM)
    c.text(24, y, fa(86), "black", 15, CREAM, "left")
    y += 20
    c.text(W - 24, y, "گوش‌دادن", "med", 14.5, CREAM)
    y += 26
    y += c.para(W - 24, y, "اتاق را خواندی. وقتی کارگردان گفت متن عوض شده، از صحنه خواستی راه بدهد، "
                           "نه اینکه خودت راه بسازی.",
                "reg", 11.5, (146, 141, 132), 356, 1.9)

    y += 34
    c.line(24, y, W - 24, y, (40, 40, 38))
    y += 28

    c.rect(24, y, W - 48, 46, fill=GOLD, radius=3)
    c.text(W / 2, y + 13, "صحنهٔ بعد", "bold", 14, (18, 18, 18), "center")
    y += 60
    c.text(W / 2, y, "همین‌جا نتیجه را ببین", "reg", 10.5, FAINT, "center")

    c.crop(y + 40).save("/project/BARDASHT-PLAY-فاز-۱/preview/04-station.png")


# ───────────────────────────── ۵. گزارش — بالا ─────────────────────────────

def build_report_top():
    c = Canvas(700)

    c.text(24, 20, "گزارش اجرای تو", "reg", 9.5, FAINT, "left")
    c.line(24, 42, W - 24, 42, (44, 44, 42))

    y = 70
    # حلقهٔ نازک — سنجه، نه کادر
    cx, cy, r = W / 2, y + 84, 80
    box = [(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S]
    c.d.arc(box, start=-90, end=162, fill=GOLD, width=int(3 * S))
    c.d.arc(box, start=162, end=270, fill=(44, 44, 41), width=int(3 * S))
    c.text(cx, cy - 34, fa(70), "black", 42, CREAM, "center")
    c.text(cx, cy + 20, "از ۱۰۰", "reg", 9.5, FAINT, "center")

    y = cy + r + 40
    c.text(W / 2, y, "صحنه‌ساز", "semi", 17, GOLD, "center")
    y += 30
    y += c.para(W / 2, y, "«در چند لحظه صحنه را در دست گرفتی؛ در چند لحظه واگذار کردی.»",
                "reg", 11.5, (166, 160, 149), 330, 1.85, "center")
    y += 20
    c.text(W / 2, y, "سه صحنه · پانزده تصمیم · یک سکوت آگاهانه", "reg", 9.5, FAINT, "center")

    y += 40
    c.line(24, y, W - 24, y, (40, 40, 38))
    y += 28

    y = section_head(c, y, "پنج محور")

    axes = [("گوش‌دادن", 87), ("درک موقعیت", 77), ("کنش‌گری", 75),
            ("کنترل و ریتم", 61), ("تصویرسازی", 51)]
    for i, (name, val) in enumerate(axes):
        strong = (i == 0)
        c.text(W - 24, y, name, "med" if strong else "reg", 12.5,
               CREAM if strong else (178, 172, 161))
        c.text(24, y, fa(val), "bold", 12, GOLD if strong else (120, 116, 108), "left")
        y += 18
        # خط نازک، بدون شیار
        bw = (W - 48) * val / 100
        c.rect(24, y, W - 48, 1.4, fill=(34, 34, 32))
        c.rect(W - 24 - bw, y, bw, 1.4, fill=GOLD if strong else (128, 124, 116))
        y += 26

    c.crop(y + 20).save("/project/BARDASHT-PLAY-فاز-۱/preview/05-report-top.png")


# ───────────────────────────── ۶. گزارش — پایین ─────────────────────────────

def build_report_bottom():
    c = Canvas(2200)

    y = 44
    y = section_head(c, y, "سه صحنه")

    scn = [
        ("نوبت توست", 69, "اتاق را خواندی، ولی وقتی متن عوض شد، از صحنه خواستی راه بدهد."),
        ("ساعت سه و ده دقیقه", 72, "به برادرت گوش دادی و خبر را گفتی؛ اما یک جا با شتاب، در را بستی."),
        ("برداشت آخر", 70, "جملهٔ نیمه‌کارهٔ طرف مقابل را نجات دادی؛ در دو لحظه، جهت کارگردان را کنار گذاشتی."),
    ]
    for name, score, desc in scn:
        c.text(W - 24, y, name, "med", 13, CREAM)
        c.text(24, y, fa(score), "black", 14, (150, 145, 135), "left")
        y += 22
        y += c.para(W - 24, y, desc, "reg", 11.5, (146, 141, 132), 356, 1.85)
        y += 16
        c.line(24, y, W - 24, y, (36, 36, 34))
        y += 20

    y += 8
    y = section_head(c, y, "دو نقطهٔ قوت")

    c.text(W - 24, y, "۰۱", "bold", 9.5, GOLD_DIM)
    y += 16
    c.text(W - 24, y, "نجات دادن جملهٔ نیمه‌کاره", "med", 13)
    y += 22
    y += c.para(W - 24, y, "در «برداشت آخر»، لحظهٔ چهارم، بازیگر مقابل جمله‌اش را رها کرد و تو ادامه دادی، "
                           "انگار جمله کامل بود. بازیگر مقابلت رنگ باخت و برگشت به صحنه؛ تو این را ساختی، "
                           "نه کارگردان.", "reg", 11.5, (146, 141, 132), 360, 1.9)
    y += 20
    c.text(W - 24, y, "۰۲", "bold", 9.5, GOLD_DIM)
    y += 16
    c.text(W - 24, y, "پاسخ به حضور، بدون سؤال", "med", 13)
    y += 22
    y += c.para(W - 24, y, "در «ساعت سه و ده دقیقه»، لحظهٔ اول، بی‌آنکه بپرسی چرا آمده، چای ریختی و "
                           "گذاشتی جلویش.", "reg", 11.5, (146, 141, 132), 360, 1.9)

    y += 34
    y = section_head(c, y, "یک زمینهٔ تمرین")

    c.text(W - 24, y, "ساختن چیزی که در متن نیست", "med", 13)
    y += 22
    y += c.para(W - 24, y, "تصویرسازی پایین‌ترین محور تو بود: ۵۱. در «نوبت توست»، وقتی کارگردان گفت متن "
                           "عوض شد، پرسیدی «می‌شود اول متن را ببینم؟».",
                "reg", 11.5, (146, 141, 132), 360, 1.9)
    y += 20

    # تمرین — نقل‌قول با خط طلایی، بدون کادر
    c.rect(W - 26, y, 2, 4, fill=GOLD_DIM)
    drill = ("تمرین: پیش از هر صحنه، یک چیز بساز که روی کاغذ نیست — یک بو، یک شیء در جیب، "
             "یک خاطرهٔ دو جمله‌ای. بعد ببین آن چیز، انتخاب اولت را عوض می‌کند یا نه.")
    hh = c.para(W - 38, y + 2, drill, "reg", 11.5, (196, 190, 178), 340, 1.95)
    c.rect(W - 26, y, 2, hh - 6, fill=GOLD_DIM)
    y += hh + 26

    c.line(24, y, W - 24, y, (40, 40, 38))
    y += 28

    # پیشنهاد مسیر — بدون کادر، با خط طلایی بالای عنوان
    c.text(W - 24, y, "دورهٔ مقدماتی ۰۱ — رایگان", "semi", 13, GOLD)
    y += 24
    y += c.para(W - 24, y, "گوش‌دادن و خواندن موقعیت را داری؛ چیزی که باید ساخته شود، تصویرسازی و ریتم "
                           "است. مقدماتی دقیقاً روی همین دو کار می‌کند.",
                "reg", 11, (146, 141, 132), 356, 1.85)
    y += 16
    c.text(W - 24, y, "دیدن دوره‌ها", "bold", 11.5, CREAM)
    tw = font("bold", 11.5).getlength("دیدن دوره‌ها") / S
    c.line(W - 24 - tw, y + 17, W - 24, y + 17, GOLD, 1.2)
    y += 44

    c.line(24, y, W - 24, y, (40, 40, 38))
    y += 28

    # محدودیت‌ها — پانویس، بدون کادر
    c.text(W - 24, y, "این گزارش چه چیزی را نمی‌گوید", "semi", 10.5, (150, 110, 110))
    y += 24
    for ln in ["تجربهٔ متنی است؛ صدا، بدن و نگاه سنجیده نمی‌شود.",
               "آزمون علمی یا روان‌شناختی نیست.",
               "آیندهٔ حرفه‌ای کسی را پیش‌بینی نمی‌کند.",
               "«صحنه‌ساز» سبک تصمیم توست، نه داوری دربارهٔ تو."]:
        c.text(W - 24, y, ln, "reg", 10.5, (128, 124, 116))
        y += 20
    y += 26

    c.line(24, y, W - 24, y, (40, 40, 38))
    y += 24

    # پیگیری — پانویس کوچک
    c.text(W - 24, y, "اگر خواستی، گزارش را نگه داریم", "med", 12, (196, 190, 178))
    y += 22
    y += c.para(W - 24, y, "گزارش همین حالا برایت باز است. اگر بخواهی، لینکش را پیامک می‌کنیم یا در "
                           "حسابت ذخیره می‌کنیم.", "reg", 10.5, (128, 124, 116), 356, 1.85)
    y += 18

    for label in ["لینک گزارش را برایم پیامک کن", "در حسابم ذخیره کن",
                  "دربارهٔ دوره‌ها با من تماس بگیرند"]:
        c.rect(W - 27, y + 3.5, 8, 8, outline=(104, 100, 94), width=0.9)
        c.text(W - 38, y, label, "reg", 11, (178, 172, 161))
        y += 24

    y += 8
    c.line(24, y, W - 24, y, (34, 34, 32))
    y += 16
    c.rect(W - 27, y + 3.5, 8, 8, outline=(86, 82, 76), width=0.9)
    c.text(W - 38, y, "اجازه می‌دهم پیام تبلیغاتی بگیرم — اختیاری", "reg", 10, (110, 106, 98))
    y += 30

    c.crop(y + 20).save("/project/BARDASHT-PLAY-فاز-۱/preview/06-report-bottom.png")


# ───────────────────────────── همه با هم ─────────────────────────────

def build_montage():
    names = ["01-main.png", "02-game.png", "03-feedback.png",
             "04-station.png", "05-report-top.png", "06-report-bottom.png"]
    ims = [Image.open(f"/project/BARDASHT-PLAY-فاز-۱/preview/{n}") for n in names]
    gap, pad = 26, 30
    maxh = max(i.height for i in ims)
    total_w = sum(i.width for i in ims) + gap * (len(ims) - 1) + pad * 2
    total_h = maxh + pad * 2
    out = Image.new("RGB", (total_w, total_h), (8, 8, 8))
    x = pad
    for im in ims:
        out.paste(im, (x, pad))
        x += im.width + gap
    out.save("/project/BARDASHT-PLAY-فاز-۱/preview/00-all-screens.png", optimize=True)


if __name__ == "__main__":
    build_main()
    build_game()
    build_feedback()
    build_station()
    build_report_top()
    build_report_bottom()
    build_montage()
    for n in ["00-all-screens.png", "01-main.png", "02-game.png", "03-feedback.png",
              "04-station.png", "05-report-top.png", "06-report-bottom.png"]:
        p = f"/project/BARDASHT-PLAY-فاز-۱/preview/{n}"
        im = Image.open(p)
        print(f"{n}: {im.width}×{im.height}  {os.path.getsize(p)//1024}KB")
