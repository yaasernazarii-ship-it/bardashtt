"""بازنویسی قاعده‌محور خبر فارسی، بدون هیچ سرویس هوش مصنوعی.

متن خبر از خودِ منبع گرفته می‌شود و بدون ساختن اطلاعات تازه یا تغییر مفاهیم،
برای انتشار در سایت آماده می‌شود:

- نرمال‌سازی نویسه‌ها، نیم‌فاصله و فاصله‌گذاری فارسی؛
- حذف عبارت‌های خبرگزاری («سینماپرس:»، «به گزارش خبرگزاری مهر،» و…)؛
- حذف پاراگراف‌ها و جمله‌های تقریباً تکراری؛
- تنوع‌بخشی به فعل‌های نقل‌قول، ضمیر «وی» و پیوندواژه‌ها فقط در بخش
  روایت (بیرون از «…» و بیرون از گفتارِ بعد از دو‌نقطهٔ نقل‌قول)؛
- ساخت عنوان تمیز (شکستن تیترهای چندبخشیِ «…/…»)، لید، خلاصه،
  متا‌دیتا و Alt تصویر.

خروجی این ماژول همان قرارداد `build_local_article` در worker.py است؛
متن منبع هرگز «ساخته» نمی‌شود و ارجاع و پیوند منبع در پایان بدنه می‌ماند.
"""

import re
from urllib.parse import unquote

ZWNJ = '\u200c'
SPACE_RE = re.compile(r'\s+')
PERSIAN_CHAR = '\u0600-\u06FF'
PERSIAN_WORD = f'[{PERSIAN_CHAR}]'
# حروف فارسی بدون رقم‌های ۰-۹ (برای تشخیص پایان جمله پس از «۱.۵»).
PERSIAN_LETTERS = '[\u0621-\u063A\u0641-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC\u06C0\u06D5]'

# سقف‌ها هماهنگ با validate_generated در worker.py
TITLE_MAX_CHARS = 150
META_TITLE_MAX_CHARS = 40
IMAGE_ALT_MAX_CHARS = 160
EXCERPT_MAX_CHARS = 300
META_DESCRIPTION_MAX_CHARS = 200
META_DESCRIPTION_MIN_CHARS = 80
SLUG_MAX_CHARS = 80
MIN_PARAGRAPH_CHARS = 30

NEWS_AGENCIES = ('سینماپرس', 'مهرنیوز', 'مهر', 'ایسنا', 'ایرنا')


# ---------------------------------------------------------------------------
# نرمال‌سازی فارسی
# ---------------------------------------------------------------------------

_CHAR_MAP = str.maketrans({
    'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ة': 'ه', 'ۀ': 'هٔ',
    '\u0640': '',  # کشیده (ـ)
    '٠': '۰', '١': '۱', '٢': '۲', '٣': '۳', '٤': '۴',
    '٥': '۵', '٦': '۶', '٧': '۷', '٨': '۸', '٩': '۹',
    '\u200e': '', '\u200f': '',  # نشانه‌های جهت راست‌به‌چپ/چپ‌به‌راست
    '\u202a': '', '\u202b': '', '\u202c': '', '\u202d': '', '\u202e': '',
    '\u2066': '', '\u2067': '', '\u2068': '', '\u2069': '',
    '\u00a0': ' ', '\u2009': ' ', '\u202f': ' ', '\t': ' ',
    '“': '«', '”': '»',
})


def _join_rules():
    """قواعد چسباندن واژه‌هایی که در منبع با فاصله آمده‌اند (نیم‌فاصله/پیوسته)."""
    z = ZWNJ
    return [
        # «می گوید» ← «می‌گوید» و «نمی شود» ← «نمی‌شود»
        (re.compile(f'(?<![{PERSIAN_CHAR}{z}])(می|نمی)\\s+(?={PERSIAN_WORD})'), r'\1' + z),
        # جمع «ها»: «فیلم ها» ← «فیلم‌ها»، «سریال های» ← «سریال‌های»
        (re.compile(f'(?<={PERSIAN_WORD})\\s+ها(?=(?:یی?|یم|یت|یش|یمان|یتان|یشان|مان|تان|شان)?(?:[\\s،؛:!؟».…)]|$))'), z + 'ها'),
        # ضمایر و قیدهای پرکاربرد
        (re.compile(f'به\\s*{z}?\\s*صورت'), 'به' + z + 'صورت'),
        (re.compile(f'به\\s*{z}?\\s*ویژه'), 'به' + z + 'ویژه'),
        (re.compile(f'به\\s*{z}?\\s*عنوان'), 'به' + z + 'عنوان'),
        (re.compile(f'به\\s*{z}?\\s*گونه\\s*{z}?\\s*ای'), 'به' + z + 'گونه' + z + 'ای'),
        (re.compile(f'به\\s*{z}?\\s*درستی'), 'به' + z + 'درستی'),
        (re.compile(f'گفت\\s*{z}?\\s*و\\s*گو'), 'گفت' + z + 'وگو'),
        # صفت برترین: «اصلی ترین» ← «اصلی‌ترین»
        (re.compile(f'(?<={PERSIAN_WORD})\\s+ترین(?=[\\s،؛:!؟».…)]|$)'), z + 'ترین'),
        (re.compile(f'فیلم\\s*{z}?\\s*ساز'), 'فیلم' + z + 'ساز'),
        (re.compile(f'فیلم\\s*{z}?\\s*نامه'), 'فیلم' + z + 'نامه'),
        (re.compile(f'فیلم{z}نامه\\s+نویس'), 'فیلم' + z + 'نامه' + z + 'نویس'),
        (re.compile(f'فیلم\\s*{z}?\\s*برداری'), 'فیلم' + z + 'برداری'),
        (re.compile(f'نقش\\s*{z}?\\s*آفرین'), 'نقش' + z + 'آفرین'),
        (re.compile(f'زنده\\s*{z}?\\s*یاد'), 'زنده' + z + 'یاد'),
        (re.compile(f'پیش\\s*کسوت'), 'پیشکسوت'),
        (re.compile(f'کهنه\\s+کار'), 'کهنه' + z + 'کار'),
        (re.compile(f'هم\\s+زمان'), 'هم' + z + 'زمان'),
        (re.compile(f'کار\\s*گردان'), 'کارگردان'),
        (re.compile(f'خبر\\s*نگار'), 'خبرنگار'),
        (re.compile(f'خبر\\s*گذاری'), 'خبرگذاری'),
    ]


_JOIN_RULES = _join_rules()

# غلط‌های پرتکرار املایی منابع خبری (فقط یکسان‌سازی نگارش، بی‌تغییر معنا).
_WORD_FIXES = (
    (re.compile(r'گفتگو'), 'گفت' + ZWNJ + 'وگو'),
    (re.compile(r'آنها'), 'آن' + ZWNJ + 'ها'),
    (re.compile(r'اینها'), 'این' + ZWNJ + 'ها'),
    (re.compile(r'خبزنگار'), 'خبرنگار'),
    (re.compile(r'خبرگذاری'), 'خبرگزاری'),
    (re.compile(r'سینمائی'), 'سینمایی'),
    (re.compile(r'آل\s+احمد'), 'آل' + ZWNJ + 'احمد'),
    (re.compile(r'تاکید'), 'تأکید'),
    (re.compile(r'میباشد'), 'می' + ZWNJ + 'باشد'),
    (re.compile(r'مینماید'), 'می' + ZWNJ + 'نماید'),
    (re.compile(r'میگردد'), 'می' + ZWNJ + 'گردد'),
    (re.compile(r'میشود'), 'می' + ZWNJ + 'شود'),
    (re.compile(r'میکند'), 'می' + ZWNJ + 'کند'),
    # تنوین‌های جاافتاده و غلط‌های پرتکرار نگارشی
    (re.compile(r'(?<![آ-ی])صرفا(?![آ-ی])'), 'صرفاً'),
    (re.compile(r'(?<![آ-ی])قطعا(?![آ-ی])'), 'قطعاً'),
    (re.compile(r'(?<![آ-ی])حتما(?![آ-ی])'), 'حتماً'),
    (re.compile(r'(?<![آ-ی])لزوما(?![آ-ی])'), 'لزوماً'),
    (re.compile(r'(?<![آ-ی])عمدا(?![آ-ی])'), 'عمداً'),
    (re.compile(r'(?<![آ-ی])تقریبا(?![آ-ی])'), 'تقریباً'),
    (re.compile(r'(?<![آ-ی])معمولا(?![آ-ی])'), 'معمولاً'),
    (re.compile(r'(?<![آ-ی])کاملا(?![آ-ی])'), 'کاملاً'),
    (re.compile(r'(?<![آ-ی])ظاهرا(?![آ-ی])'), 'ظاهراً'),
    (re.compile(r'(?<![آ-ی])واقعا(?![آ-ی])'), 'واقعاً'),
    (re.compile(r'(?<![آ-ی])اولا(?![آ-ی])'), 'اولاً'),
    (re.compile(r'(?<![آ-ی])ثانیا(?![آ-ی])'), 'ثانیاً'),
    (re.compile(r'(?<![آ-ی])ثالثا(?![آ-ی])'), 'ثالثاً'),
    (re.compile(r'تأئید'), 'تأیید'),
    (re.compile(r'(?<![آ-ی])همزمان(?![آ-ی])'), 'هم' + ZWNJ + 'زمان'),
    (re.compile(r'(?<![آ-ی])براین(?=\s+که)'), 'بر این'),
    (re.compile(r'علیه\s+السلام'), 'علیه' + ZWNJ + 'السلام'),
)


def normalize_persian(text):
    """یکسان‌سازی نویسه‌ها و فاصله‌گذاری فارسی (بدون تغییر واژه‌ها)."""
    if not text:
        return ''
    s = text.translate(_CHAR_MAP)
    # نیم‌فاصلهٔ نادرستِ منابع: «زنده ‌شد» یا «مصنوعی‌ نشده» ← حذف نیم‌فاصله و
    # نگه‌داشتن فاصله؛ اگر واژه مرکب واقعی باشد (مثل «می شود») قاعده‌های
    # چسباندن پایین‌تر آن را درست به هم می‌چسبانند.
    s = re.sub(f'\\s+{ZWNJ}', ' ', s)
    s = re.sub(f'{ZWNJ}\\s+', ' ', s)
    s = re.sub(f'{ZWNJ}است(?![آ-ی])', ' است', s)
    s = SPACE_RE.sub(' ', s)
    # سه‌نقطه و نشانه‌های تکراری
    s = re.sub(r'\.{3,}', '…', s)
    s = re.sub(r'([،؛])\1+', r'\1', s)
    # فاصله پیش از نشانه‌ها برداشته و پس از آن‌ها یک فاصله گذاشته می‌شود.
    s = re.sub(r'\s+([،؛؟!»])', r'\1', s)
    s = re.sub(f'(?<={PERSIAN_LETTERS}|»)\\s+\\.', '.', s)
    s = re.sub(r'([،؛؟!])\s*', r'\1 ', s)
    # دو‌نقطه: نه ساعت (۱۲:۳۰) و نه نشانی اینترنتی (https://)
    s = re.sub(r'\s*:\s*(?![/\d])', ': ', s)
    s = re.sub(f'(?<={PERSIAN_LETTERS}|»)\\.(?={PERSIAN_WORD}«)', '. ', s)
    s = re.sub(f'(?<={PERSIAN_LETTERS}|»)\\.(?={PERSIAN_WORD})', '. ', s)
    # گیومه: « متن » ← «متن»
    s = re.sub(r'«\s+', '«', s)
    s = re.sub(f'(?<={PERSIAN_WORD})«', ' «', s)
    s = re.sub(f'»(?={PERSIAN_WORD})', '» ', s)
    s = re.sub(r'\s+»', '»', s)
    s = re.sub(r'\(\s+', '(', s)
    s = re.sub(r'\s+\)', ')', s)
    s = re.sub(r'\s+([،؛؟!])', r'\1', s)
    for pattern, replacement in _JOIN_RULES:
        s = pattern.sub(replacement, s)
    for pattern, replacement in _WORD_FIXES:
        s = pattern.sub(replacement, s)
    s = re.sub(r'\s+([،؛؟!])', r'\1', s)
    s = SPACE_RE.sub(' ', s).strip()
    return s


# ---------------------------------------------------------------------------
# حذف عبارت‌های خبرگزاری
# ---------------------------------------------------------------------------

_AGENCY_ALT = '|'.join(re.escape(a) for a in NEWS_AGENCIES)
_AGENCY = f'(?:خبرگزاری\\s+)?(?:{_AGENCY_ALT})'

_PREFIX_PATTERNS = (
    # «سینماپرس: …»، «مهر- …»
    (re.compile(f'^\\s*[«"]?{_AGENCY}[»"]?\\s*[:：\\-–—]\\s*'), ''),
    # «به گزارش خبرگزاری مهر به نقل از ورایتی، …» ← «به نقل از ورایتی، …»
    (re.compile(f'^\\s*به\\s+گزارش\\s+(?:خبرنگار\\s+)?{_AGENCY}\\s+به\\s+نقل\\s+از\\s+'), 'به نقل از '),
    # «به گزارش خبرنگار مهر، …»، «به گزارش سینماپرس ، …»
    (re.compile(f'^\\s*به\\s+گزارش\\s+(?:خبرنگار\\s+)?{_AGENCY}\\s*(?:[،,:]\\s*|\\s+)'), ''),
    # «تهران- ایرنا- …»
    (re.compile(f'^\\s*[^،.:\\n]{{2,20}}\\s*[-–—]\\s*(?:{_AGENCY_ALT})\\s*[-–—]\\s*'), ''),
)


def strip_agency_prefix(text):
    """عبارت خبرگزاری از ابتدای پاراگراف برداشته می‌شود (ارجاع در پانویس می‌ماند)."""
    value = text
    for pattern, replacement in _PREFIX_PATTERNS:
        new = pattern.sub(replacement, value, count=1)
        if new != value:
            value = new.strip()
            break
    return value


# ---------------------------------------------------------------------------
# شباهت و حذف تکرار
# ---------------------------------------------------------------------------

STOP_WORDS = frozenset({
    'و', 'در', 'به', 'از', 'که', 'این', 'آن', 'را', 'با', 'برای', 'تا', 'بر',
    'اما', 'یا', 'هم', 'نیز', 'است', 'هست', 'بود', 'شد', 'شده', 'شود', 'یک',
    'اگر', 'چون', 'پس', 'وی', 'او', 'های', 'ها', 'می', 'نمی', 'باشد', 'بودند',
    'شوند', 'کرد', 'کند', 'کرده', 'شدند', 'نیست', 'دارد', 'دارند', 'خود',
})

_TOKEN_RE = re.compile(f'[{PERSIAN_CHAR}A-Za-z0-9]+')


def _tokens(text):
    return [token.replace(ZWNJ, '') for token in _TOKEN_RE.findall(text)]


def _shingles(tokens, size=3):
    if len(tokens) < size:
        return {tuple(tokens)} if tokens else set()
    return {tuple(tokens[i:i + size]) for i in range(len(tokens) - size + 1)}


def _containment(first, second):
    if not first or not second:
        return 0.0
    return len(first & second) / min(len(first), len(second))


def _dedupe_paragraphs(paragraphs, threshold=0.78):
    """پاراگراف‌های تقریباً یکسان که منبع دوبار آورده را یکی می‌کند."""
    kept = []
    kept_shingles = []
    for paragraph in paragraphs:
        grams = _shingles(_tokens(paragraph))
        duplicate = any(_containment(grams, other) >= threshold for other in kept_shingles)
        if duplicate:
            continue
        kept.append(paragraph)
        kept_shingles.append(grams)
    return kept


_SENTENCE_SPLIT = re.compile(r'(?<=[.!؟…])\s+')
_PROTECTED_SENTENCE = re.compile(r'[«»":؛]')


def _dedupe_sentences(paragraphs, threshold=0.9):
    """جمله‌های تقریباً یکسانِ متن روایی (بدون نقل‌قول) را حذف می‌کند.

    فقط جمله‌های سادهٔ روایی مقایسه می‌شوند؛ جمله‌ای که گیومه یا دو‌نقطه دارد
    (یعنی نقل‌قول یا گفتار است) هرگز دست نمی‌خورد. جملهٔ کوتاه‌تر که محتوایش
    در جملهٔ بلندتر آمده حذف می‌شود تا اطلاعاتی از بین نرود.
    """
    kept_sources = []  # (tokens set, sentence id)
    drops = set()
    sentence_id = 0
    for paragraph in paragraphs:
        for sentence in _SENTENCE_SPLIT.split(paragraph):
            sentence = sentence.strip()
            if not sentence:
                continue
            if _PROTECTED_SENTENCE.search(sentence):
                continue
            words = [w for w in _tokens(sentence) if w not in STOP_WORDS]
            if len(words) < 4:
                continue
            tokens = set(words)
            sentence_id += 1
            current = (tokens, sentence_id)
            duplicate = False
            for tokens_kept, kept_id in kept_sources:
                if kept_id in drops:
                    continue
                similarity = _containment(tokens, tokens_kept)
                if similarity >= threshold:
                    if len(tokens) > len(tokens_kept):
                        drops.add(kept_id)
                    else:
                        drops.add(sentence_id)
                        duplicate = True
                    break
            if not duplicate:
                kept_sources.append(current)
    if not drops:
        return paragraphs
    # بازسازی پاراگراف‌ها با حذف جمله‌های علامت‌خورده
    result = []
    sentence_id = 0
    for paragraph in paragraphs:
        sentences = _SENTENCE_SPLIT.split(paragraph)
        kept_parts = []
        for sentence in sentences:
            sentence = sentence.strip()
            if not sentence:
                continue
            if _PROTECTED_SENTENCE.search(sentence):
                kept_parts.append(sentence)
                continue
            words = [w for w in _tokens(sentence) if w not in STOP_WORDS]
            if len(words) < 4:
                kept_parts.append(sentence)
                continue
            sentence_id += 1
            if sentence_id not in drops:
                kept_parts.append(sentence)
        rebuilt = ' '.join(kept_parts).strip()
        if rebuilt:
            result.append(rebuilt)
    return result


# ---------------------------------------------------------------------------
# لید مقدمه‌ای («… در گفت‌وگو با سینماپرس مطرح کرد:»)
# ---------------------------------------------------------------------------

_LIST_INTRO = re.compile(
    r'(?:به\s+شرح\s+زیر|به\s+قرار\s+زیر|به\s+ترتیب\s+زیر|فهرست|شامل|عبارت\s*اند\s+از|فهرست\s+آثار)'
)
_REPORTING_HINT = re.compile(
    r'(?:گفت|اظهار|بیان\s+کرد|بیان\s+داشت|افزود|تأکید|تصریح|خاطرنشان|توضیح\s+داد|'
    r'تشریح|عنوان\s+کرد|مطرح\s+کرد|شرح\s+داد|ادامه\s+داد|اعلام\s+کرد)'
)


def _merge_intro_lines(paragraphs):
    """خط مقدمهٔ خبرِ گفت‌وگو را به بند بعدی می‌چسباند یا اگر تکراری است حذف می‌کند."""
    result = []
    index = 0
    while index < len(paragraphs):
        paragraph = paragraphs[index]
        is_intro = (paragraph.endswith((':', '：')) and len(paragraph) <= 200
                    and index + 1 < len(paragraphs))
        if is_intro and not _LIST_INTRO.search(paragraph):
            following = paragraphs[index + 1]
            # بند بعدی خودش گوینده/فعل نقل‌قول دارد؛ مقدمه فقط تکرار است.
            if _REPORTING_HINT.search(following[:220]):
                index += 1
                continue
            result.append(paragraph + ' ' + following)
            index += 2
            continue
        result.append(paragraph)
        index += 1
    return result


# ---------------------------------------------------------------------------
# بازنویسی بخش روایت: فعل‌ها، ضمیر و پیوندواژه‌ها
# ---------------------------------------------------------------------------

_VERB_OPTIONS = {
    'speech': ('گفت', 'اظهار کرد', 'بیان کرد'),
    'add': ('افزود', 'اضافه کرد'),
    'emphasis': ('تأکید کرد', 'تصریح کرد'),
    'note': ('خاطرنشان کرد', 'یادآور شد', 'خاطرنشان ساخت'),
    'explain': ('توضیح داد', 'تشریح کرد', 'شرح داد'),
    'continue': ('ادامه داد', 'در ادامه گفت'),
    'state': ('عنوان کرد', 'بیان کرد'),
    'propose': ('مطرح کرد', 'طرح کرد'),
    'announce': ('اعلام کرد', 'خبر داد'),
}

_VERB_FAMILY = {
    'گفت': 'speech',
    'اظهار کرد': 'speech', 'اظهار داشت': 'speech',
    'بیان کرد': 'speech', 'بیان داشت': 'speech',
    'افزود': 'add', 'اضافه کرد': 'add',
    'تأکید کرد': 'emphasis', 'تصریح کرد': 'emphasis',
    'خاطرنشان کرد': 'note', 'خاطرنشان ساخت': 'note', 'یادآور شد': 'note',
    'توضیح داد': 'explain', 'تشریح کرد': 'explain', 'شرح داد': 'explain',
    'ادامه داد': 'continue', 'در ادامه گفت': 'continue',
    'عنوان کرد': 'state',
    'مطرح کرد': 'propose', 'طرح کرد': 'propose',
    'اعلام کرد': 'announce', 'خبر داد': 'announce',
}

_VERB_RE = re.compile(
    f'(?<![{PERSIAN_CHAR}{ZWNJ}])(?:'
    + '|'.join(re.escape(verb) for verb in sorted(_VERB_FAMILY, key=len, reverse=True))
    + f')(?![{PERSIAN_CHAR}{ZWNJ}])'
)

_VI_RE = re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])وی(?![{PERSIAN_CHAR}{ZWNJ}])')

# «همچنین» فقط در آغاز جملهٔ روایی (نه میانهٔ جمله و نه در گفتار) عوض می‌شود.
_INITIAL_ALSO_RE = re.compile(r'(^|[.!؟…]\s+)همچنین(?=\s)')

# نشانهٔ دو‌نقطه پس از فعل نقل‌قول: بقیهٔ پاراگراف گفتارِ نقل‌شده است و دست نمی‌خورد.
_SPEECH_COLON = re.compile(
    f'(?:'
    + '|'.join(re.escape(verb) for verb in sorted(_VERB_FAMILY, key=len, reverse=True))
    + f')\\s*[:：]\\s*$'
)

# (الگو، خانواده، گزینه‌ها) — گزینه‌ها با گردش نوبتی انتخاب می‌شوند و اگر گزینه
# با متن اصلی یکی باشد، متن اصلی دست نمی‌خورد.
_PHRASE_RULES = (
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])در\\s+حال\\s+حاضر(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'now', ('اکنون', 'در حال حاضر')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])بر\\s+اساس(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'based', ('بر پایهٔ', 'مطابق', 'بر اساس')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])با\\s+این\\s+حال(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'however', ('با این وجود', 'با این حال')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])بنابراین(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'therefore', ('از این رو', 'بنابراین')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])(?:پس|بعد)\\s+از(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'after', ('پس از', 'بعد از')),
    (re.compile(f'در\\s+این\\s+(?:زمینه|خصوص|رابطه)(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'about', ('در این باره', 'در این زمینه')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])در\\s+مورد(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'regarding', ('دربارهٔ',)),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])انجام\\s+شده\\s+است(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'done', ('صورت گرفته است', 'انجام شده است')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])انجام\\s+خواهد\\s+شد(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'done', ('صورت خواهد گرفت', 'انجام خواهد شد')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])انجام\\s+می\\s*{ZWNJ}?\\s*شود(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'done', ('صورت می‌گیرد', 'انجام می‌شود')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])انجام\\s+شده(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'done', ('صورت گرفته', 'انجام شده')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])انجام\\s+شد(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'done', ('صورت گرفت', 'انجام شد')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])رونمایی(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'unveil', ('پرده‌برداری', 'رونمایی')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])منتشر\\s+شد(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'publish', ('منتشر گردید', 'منتشر شد')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])آغاز\\s+شد(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'begin', ('آغاز گردید', 'آغاز شد')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])برگزار\\s+شد(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'hold', ('برگزار گردید', 'برگزار شد')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])برگزار\\s+می\\s*{ZWNJ}?\\s*شود(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'hold', ('برگزار می‌گردد', 'برگزار می‌شود')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])پایان\\s+یافت(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'end', ('به پایان رسید', 'پایان یافت')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])می\\s*{ZWNJ}?\\s*باشند(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'be', ('هستند', 'می‌باشند')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])می\\s*{ZWNJ}?\\s*باشد(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'be', ('است', 'می‌باشد')),
    (re.compile(f'(?<![{PERSIAN_CHAR}{ZWNJ}])آن\\s*{ZWNJ}?\\s*ها(?![{PERSIAN_CHAR}{ZWNJ}])'),
     'them', ('آنان', 'آن‌ها')),
)


class _StyleState:
    """وضعیت چرخش واژه‌ها در طول یک خبر تا تکرار پشت‌سرهم پیش نیاید."""

    def __init__(self):
        self.cursor = {}
        self.last = {}
        self.vi_toggle = 0

    def pick(self, family, original, options):
        if len(options) == 1:
            chosen = options[0]
            if chosen == original:
                return original
            self.last[family] = chosen
            return chosen
        cursor = self.cursor.get(family, 0)
        last = self.last.get(family)
        chosen = None
        chosen_index = cursor
        for step in range(len(options)):
            index = (cursor + step) % len(options)
            candidate = options[index]
            if candidate == last:
                continue
            chosen = candidate
            chosen_index = index
            break
        if chosen is None:
            chosen_index = cursor
            chosen = options[cursor]
        self.cursor[family] = (chosen_index + 1) % len(options)
        self.last[family] = chosen
        return chosen

    def rewrite_narration(self, text):
        """بازنویسی بخش روایت (بیرون از نقل‌قول): فعل‌ها، «وی» و پیوندواژه‌ها."""
        def replace_verb(match):
            verb = match.group(0)
            family = _VERB_FAMILY[verb]
            return self.pick(family, verb, _VERB_OPTIONS[family])

        text = _VERB_RE.sub(replace_verb, text)

        def replace_vi(_match):
            self.vi_toggle += 1
            return 'او' if self.vi_toggle % 2 else 'وی'

        text = _VI_RE.sub(replace_vi, text)

        def replace_also(match):
            chosen = self.pick('also', 'همچنین', ('افزون بر این', 'همچنین'))
            return match.group(1) + chosen

        text = _INITIAL_ALSO_RE.sub(replace_also, text)

        for pattern, family, options in _PHRASE_RULES:
            def replace_phrase(match, family=family, options=options):
                original = match.group(0)
                normalized_original = normalize_persian(original)
                return self.pick(family, normalized_original, options)

            text = pattern.sub(replace_phrase, text)
        return text


def _split_segments(text):
    """متن را به قطعه‌های (نوع، متن) می‌شکند: n = روایت، s = گفتار/نقل‌قول."""
    segments = []
    buffer = []
    kind = 'n'
    outer_kind = 'n'
    quote_opener = ''
    i = 0
    length = len(text)

    def flush():
        chunk = ''.join(buffer)
        buffer.clear()
        if chunk:
            segments.append((kind, chunk))

    while i < length:
        char = text[i]
        if quote_opener:
            buffer.append(char)
            i += 1
            if (quote_opener == '«' and char == '»') or (quote_opener == '"' and char == '"'):
                flush()
                quote_opener = ''
                kind = outer_kind
            continue
        if char in '«"':
            flush()
            outer_kind = kind
            kind = 'q'  # داخل گیومه فقط نرمال‌سازی شده است؛ بازنویسی نمی‌شود
            quote_opener = char
            buffer.append(char)
            i += 1
            continue
        if kind == 'n' and char in ':：':
            buffer.append(char)
            if _SPEECH_COLON.search(''.join(buffer)):
                flush()
                kind = 's'
            i += 1
            continue
        buffer.append(char)
        i += 1
    flush()
    return segments


def rewrite_paragraph(paragraph, state):
    """پاراگراف را می‌شکند و فقط بخش روایتش را بازنویسی می‌کند."""
    parts = []
    for kind, chunk in _split_segments(paragraph):
        if kind == 'n':
            parts.append(state.rewrite_narration(chunk))
        else:
            parts.append(chunk)
    result = SPACE_RE.sub(' ', ''.join(parts)).strip()
    return result


# ---------------------------------------------------------------------------
# برش متن، عنوان، خلاصه و متا‌دیتا
# ---------------------------------------------------------------------------

DANGLING_WORDS = frozenset({
    'و', 'در', 'از', 'به', 'که', 'با', 'را', 'تا', 'بر', 'این', 'آن', 'برای',
    'اگر', 'یا', 'هم', 'نیز', 'چون', 'پس', 'اما', 'ولی', 'یک', 'است', 'بود',
    'شد', 'شده', 'خواهد', 'می', 'نمی', 'هر', 'چه', 'بی', 'زیر', 'روی',
})


def _close_quotes(text):
    """اگر برش وسط «…» افتاده باشد، گیومه را می‌بندد."""
    while text.count('«') > text.count('»'):
        text += '»'
    return text


def _finish_clip(base, ellipsis='…'):
    """گیومهٔ باز را بعد از سه‌نقطه می‌بندد: «شمال…»"""
    opened = base.count('«') - base.count('»')
    if opened > 0:
        return base + ellipsis + '»' * opened
    return base + ellipsis


def clip_text(value, limit):
    """برش متن در مرز واژه با بستن گیومه و حذف واژه‌های آویزان."""
    text = SPACE_RE.sub(' ', value or '').strip()
    if limit <= 0:
        return ''
    if len(text) <= limit:
        return text
    budget = limit - 1  # جای «…»
    cut = text[:budget + 1]
    if ' ' in cut:
        cut = cut.rsplit(' ', 1)[0]
    cut = cut.rstrip('،,.;:؛')
    words = cut.split()
    while words and words[-1] in DANGLING_WORDS:
        words.pop()
    base = ' '.join(words).rstrip('،,.;:؛')
    if not base:
        base = text[:budget]
    while len(_finish_clip(base)) > limit:
        if ' ' not in base:
            while base and len(_finish_clip(base)) > limit:
                base = base[:-1].rstrip('،,.;:؛')
            break
        base = base.rsplit(' ', 1)[0].rstrip('،,.;:؛')
        while base and base.split() and base.split()[-1] in DANGLING_WORDS:
            base = base.rsplit(' ', 1)[0] if ' ' in base else ''
    return _finish_clip(base)


def clip_sentences(text, limit):
    """اگر ممکن باشد در پایان جمله می‌برد، وگرنه در مرز واژه."""
    text = SPACE_RE.sub(' ', text or '').strip()
    if len(text) <= limit:
        return text
    best = 0
    for match in re.finditer(r'[.!؟…](?=\s)', text):
        end = match.end()
        if end <= limit and end >= int(limit * 0.55):
            best = end
    if best:
        candidate = text[:best].strip()
        if candidate.count('«') <= candidate.count('»'):
            return candidate
    return clip_text(text, limit)


def _plain_head(value, limit):
    """برش ساده در مرز واژه بدون سه‌نقطه (برای اسلاگ)."""
    text = SPACE_RE.sub(' ', value or '').strip()
    if len(text) <= limit:
        return text
    cut = text[:limit + 1]
    if ' ' in cut:
        cut = cut.rsplit(' ', 1)[0]
    return cut.strip(' -،,.;:؛')


_TITLE_PREFIX = re.compile(f'^\\s*[«"]?{_AGENCY}[»"]?\\s*[:：\\-–—]\\s*')
# «تهران- ایرنا- تیتر…»: محل گزارش + نام خبرگزاری در آغاز تیتر
_TITLE_DATELINE = re.compile(f'^\\s*[^،.:\\n]{{2,20}}\\s*[-–—]\\s*(?:{_AGENCY_ALT})\\s*[-–—]\\s*')
_TITLE_SPLIT = re.compile(r'\s*[/|]\s*')
_TITLE_TAIL = re.compile(r'[\s،,؛:.\-–—]+$')


def clean_title(title):
    """عنوان منبع را تمیز می‌کند و تیتر چندبخشی «…/…» را به تیتر اصلی می‌شکند."""
    value = normalize_persian(title or '')
    value = _TITLE_DATELINE.sub('', value)
    value = _TITLE_PREFIX.sub('', value)
    value = SPACE_RE.sub(' ', value).strip(' -–—|')
    parts = [part.strip(' /|') for part in _TITLE_SPLIT.split(value) if part.strip(' /|')]
    parts = [part for part in parts if part]
    if len(parts) >= 2 and len(value) > 80:
        main = next((part for part in parts if len(part) >= 15), parts[0])
        value = main
    value = _TITLE_TAIL.sub('', value)
    value = SPACE_RE.sub(' ', value).strip()
    return clip_text(value, TITLE_MAX_CHARS)


def _balanced(text):
    return text.count('«') == text.count('»')


def _make_meta_title(title):
    """تیتر متا: بخش نخستِ معنادار تیتر تا سقف ۴۰ نویسه، با حفظ گیومه‌ها."""
    if len(title) <= META_TITLE_MAX_CHARS:
        return title
    for separator in ('؛', ':', '،'):
        if separator not in title:
            continue
        head = title.split(separator, 1)[0].strip(' ،؛:.')
        if not _balanced(head):
            continue
        if len(head) >= 18:
            return clip_text(head, META_TITLE_MAX_CHARS)
    return clip_text(title, META_TITLE_MAX_CHARS)


def _make_meta_description(lead, extra, title, source_name):
    attempts = (
        lead,
        f'{lead} {extra}'.strip(),
        f'{lead} — {title}'.strip(' —'),
        f'{lead} — {title} | {source_name}'.strip(' —'),
        f'{lead} — {title} | {source_name} | خانه برداشت'.strip(' —'),
    )
    for candidate in attempts:
        text = clip_sentences(candidate, META_DESCRIPTION_MAX_CHARS)
        if len(text) >= META_DESCRIPTION_MIN_CHARS:
            return text
    return clip_text(attempts[-1], META_DESCRIPTION_MAX_CHARS)


# ---------------------------------------------------------------------------
# ساخت نهایی مطلب
# ---------------------------------------------------------------------------

def build_local_article(source_name, attribution, title, text, url,
                        max_body_chars=12000):
    """مطلب سایت را با بازنویسی قاعده‌محور از متن منبع می‌سازد (بدون هوش مصنوعی)."""
    title = clean_title(title)
    if not title:
        raise ValueError('عنوان منبع خالی است.')

    paragraphs = []
    for raw in (text or '').split('\n'):
        paragraph = normalize_persian(raw)
        paragraph = strip_agency_prefix(paragraph)
        paragraph = SPACE_RE.sub(' ', paragraph).strip()
        if len(paragraph) >= MIN_PARAGRAPH_CHARS:
            paragraphs.append(paragraph)
    if not paragraphs:
        raise ValueError('متن کافی از منبع استخراج نشد.')

    paragraphs = _dedupe_paragraphs(paragraphs)
    paragraphs = _merge_intro_lines(paragraphs)
    paragraphs = _dedupe_sentences(paragraphs)

    state = _StyleState()
    paragraphs = [rewrite_paragraph(paragraph, state) for paragraph in paragraphs]
    paragraphs = [paragraph for paragraph in paragraphs if paragraph]
    if not paragraphs:
        raise ValueError('متن کافی از منبع استخراج نشد.')

    lead, rest = paragraphs[0], paragraphs[1:]
    footer = [
        f'به گزارش خانواده برداشت، به نقل از {attribution}.',
        f'پیوند منبع: {unquote(url)}',
    ]
    # سقف حجم متن: پاراگراف‌ها به ترتیب اضافه می‌شوند تا به سقف برسیم.
    budget = max_body_chars - len(lead) - len('\n'.join(footer)) - 64
    kept = []
    for part in rest:
        if len(part) + 1 > budget:
            break
        kept.append(part)
        budget -= len(part) + 1
    body_lines = [lead]
    if kept:
        body_lines.append('## جزئیات خبر')
        body_lines.extend(kept)
    body_lines.extend(footer)
    body = '\n'.join(body_lines)

    extra = kept[0] if kept else ''
    excerpt = clip_sentences(lead, EXCERPT_MAX_CHARS)
    meta_description = _make_meta_description(lead, extra, title, source_name)
    return {
        'title': title,
        'slug': _plain_head(title, SLUG_MAX_CHARS),
        'meta_title': _make_meta_title(title),
        'meta_description': meta_description,
        'excerpt': excerpt,
        'image_alt': clip_text(title, IMAGE_ALT_MAX_CHARS),
        'body': body,
        'faq': [],
        'tags': [],
        'category': None,
    }
