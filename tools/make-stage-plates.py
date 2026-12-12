"""سه پلیت نورپردازی‌شده از یک عکس صحنه — یک ست، سه حالت نور."""
import numpy as np
from PIL import Image, ImageEnhance
import os

SRC = "/project/outputs/assets/image-0ab8c528.jpg"
OUT = "/project/nextjs/public/play/stage"
os.makedirs(OUT, exist_ok=True)

PLATES = {
    # صحنه ۱ — اتاق انتظار کستینگ، نور سرد روز
    "s1": dict(box=(0, 0, 2560, 1440), sat=0.50, bri=1.16, con=0.94,
               tint=(146, 180, 222), tint_a=0.62, shade=(18, 30, 48), shade_a=0.12,
               lift=0.055, lift_val=96),
    # صحنه ۲ — آشپزخانه، شب، یک چراغ گرم. کادر تنگ‌تر
    "s2": dict(box=(470, 180, 470 + 1660, 180 + 934), sat=0.92, bri=0.88, con=1.06,
               tint=(214, 132, 54), tint_a=0.40, shade=(28, 16, 8), shade_a=0.26),
    # صحنه ۳ — پشت صحنه، نور سرد، کادر باز
    "s3": dict(box=(120, 40, 120 + 2320, 40 + 1305), sat=0.62, bri=0.74, con=1.16,
               tint=(84, 136, 200), tint_a=0.58, shade=(8, 18, 34), shade_a=0.40),
}


def soft_light(base, tint, a):
    """soft-light در فضای ۰..۱، سپس آمیخته با alpha."""
    b = base / 255.0
    t = np.array(tint, dtype=np.float32) / 255.0
    sl = np.where(t <= 0.5,
                  2 * b * t + b * b * (1 - 2 * t),
                  2 * b * (1 - t) + np.sqrt(b) * (2 * t - 1))
    out = b * (1 - a) + sl * a
    return np.clip(out * 255.0, 0, 255)


for key, c in PLATES.items():
    im = Image.open(SRC).convert("RGB").crop(c["box"])
    im = ImageEnhance.Color(im).enhance(c["sat"])
    im = ImageEnhance.Brightness(im).enhance(c["bri"])
    im = ImageEnhance.Contrast(im).enhance(c["con"])

    arr = np.asarray(im, dtype=np.float32)
    arr = soft_light(arr, c["tint"], c["tint_a"])
    shade = np.array(c["shade"], dtype=np.float32)
    arr = arr * (1 - c["shade_a"]) + (arr * shade / 255.0) * c["shade_a"] * 255.0 / 255.0 * 1.0
    if c.get("lift"):
        arr = arr * (1 - c["lift"]) + c["lift"] * c["lift_val"]
    arr = np.clip(arr, 0, 255)
    im = Image.fromarray(arr.astype(np.uint8))

    for w in (1280, 1920, 2560):
        h = round(w * 9 / 16)
        out = im.resize((w, h), Image.LANCZOS)
        f = f"{OUT}/stage-{key}-{w}.webp"
        out.save(f, "WEBP", quality=74 if w >= 1920 else 78, method=6)
        print(f, f"{os.path.getsize(f)/1024:.0f}KB")
