"""Run with a Python that has Pillow: python3 scripts/grade-country-photos.py

Crop the country photos to 2:1 and give them one shared grade, so the cards look uniform.

Per photo: crop at its focal point, even out brightness and contrast (stretch the
1st-99th percentile of luminance, then set the average to one target), keep only a
little of the original colour, and tint everything with the same warm duotone.
Writes apps/web/public/images/countries/<code>-<n>-<width>.jpg (no metadata) and a
contact sheet for review.
"""
import os
from PIL import Image, ImageOps

SRC = "/Users/sri/Personal Projects/Code Documents/via_images/travel card pics"
OUT = "/Users/sri/Personal Projects/Via/apps/web/public/images/countries"
SHEET = os.environ.get("SHEET", "/tmp/country-photos-sheet.jpg")
NAMES = {"brazil": "br", "france": "fr", "greece": "gr", "italy": "it", "japan": "jp",
         "mexico": "mx", "portugal": "pt", "spain": "es", "thailand": "th", "turkiye": "tr"}
# Where each photo's subject is: (x, y) centre as a share of width and height, and
# a zoom (1 = full width; 1.3 = the crop is 1/1.3 of the width, so it closes in).
FOCUS = {
    "brazil": (0.6, 0.55, 1.4), "brazil_2": (0.55, 0.48, 1.0), "brazil_3": (0.5, 0.55, 1.0),
    "france": (0.6, 0.45, 1.0), "france_2": (0.5, 0.55, 1.0), "france_3": (0.5, 0.55, 1.4),
    "greece": (0.65, 0.6, 1.3), "greece_2": (0.55, 0.45, 1.3), "greece_3": (0.5, 0.62, 1.0),
    "italy": (0.5, 0.45, 1.0), "italy_2": (0.4, 0.55, 1.3), "italy_3": (0.4, 0.5, 1.2),
    "japan": (0.5, 0.5, 1.0), "japan_2": (0.5, 0.5, 1.0), "japan_3": (0.5, 0.5, 1.0),
    "mexico": (0.45, 0.45, 1.0), "mexico_2": (0.5, 0.72, 1.0), "mexico_3": (0.5, 0.45, 1.0),
    "portugal": (0.5, 0.5, 1.0), "portugal_2": (0.5, 0.45, 1.2), "portugal_3": (0.6, 0.52, 1.0),
    "spain": (0.6, 0.32, 1.0), "spain_2": (0.5, 0.45, 1.0), "spain_3": (0.55, 0.6, 1.0),
    "thailand": (0.5, 0.45, 1.0), "thailand_2": (0.35, 0.5, 1.3), "thailand_3": (0.7, 0.62, 1.0),
    "turkiye": (0.5, 0.5, 1.0), "turkiye_2": (0.5, 0.4, 1.0), "turkiye_3": (0.55, 0.5, 1.0),
}
WIDTHS = [640, 1280]

# The grade
TARGET_MEAN = 0.50     # average brightness after levelling (0-1)
KEEP_COLOR = 0.22      # share of the original saturation kept
TINT = 0.60            # how much of the duotone goes on top
SHADOW = (46, 40, 34)  # warm ink
HIGHLIGHT = (236, 228, 214)  # linen


def crop(img, w, focus):
    """A 2:1 window centred on the subject (clamped to the photo), resized to w wide."""
    fx, fy, zoom = focus
    cw = min(img.width / zoom, img.height * 2)
    ch = cw / 2
    x = max(0, min(img.width - cw, fx * img.width - cw / 2))
    y = max(0, min(img.height - ch, fy * img.height - ch / 2))
    box = tuple(round(v) for v in (x, y, x + cw, y + ch))
    return img.crop(box).resize((w, w // 2), Image.LANCZOS)


def level_lut(gray):
    hist = gray.histogram()
    total = sum(hist)
    def pct(p):
        acc = 0
        for v, n in enumerate(hist):
            acc += n
            if acc >= total * p:
                return v
        return 255
    lo, hi = pct(0.01), pct(0.99)
    hi = max(hi, lo + 1)
    stretched = [min(1.0, max(0.0, (v - lo) / (hi - lo))) for v in range(256)]
    mean = sum(stretched[v] * n for v, n in enumerate(hist)) / total
    # Gamma that moves the average to the target
    import math
    g = math.log(TARGET_MEAN) / math.log(max(1e-3, min(0.999, mean)))
    return [round(255 * (s ** g)) for s in stretched]


def grade(img):
    img = img.convert("RGB")
    lut = level_lut(img.convert("L"))
    img = img.point(lut * 3)
    gray = img.convert("L")
    muted = Image.blend(gray.convert("RGB"), img, KEEP_COLOR)
    duo = ImageOps.colorize(gray, black=SHADOW, white=HIGHLIGHT)
    return Image.blend(muted, duo, TINT)


os.makedirs(OUT, exist_ok=True)
thumbs = []
for stem, focus in FOCUS.items():
    country, _, n = stem.partition("_")
    code, num = NAMES[country], n or "1"
    src = ImageOps.exif_transpose(Image.open(os.path.join(SRC, f"{stem}.jpg")))
    for w in WIDTHS:
        out = grade(crop(src, w, focus))
        dst = os.path.join(OUT, f"{code}-{num}-{w}.jpg")
        out.save(dst, "JPEG", quality=78, optimize=True, progressive=True)
        if w == 640:
            thumbs.append(out.resize((320, 160)))
    print(f"{code}-{num}", os.path.getsize(os.path.join(OUT, f"{code}-{num}-1280.jpg")) // 1024, "KB @1280")

sheet = Image.new("RGB", (3 * 320 + 4 * 8, 10 * 160 + 11 * 8), "white")
for i, t in enumerate(thumbs):
    sheet.paste(t, (8 + (i % 3) * 328, 8 + (i // 3) * 168))
sheet.save(SHEET, quality=85)
