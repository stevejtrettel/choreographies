# Crop Simó's figures out of the paper for the comparison page (NOTES.md §9).
#   python3 slop/prototypes/eight-demo/simo-figs.py
# Needs pdftoppm (poppler), PIL, ~/Downloads/Simo_Eight.pdf. Writes PNGs to
# output/eight-section/survey/demo/ (served at /eight-section/demo/):
#   simo-fig2.png (p. 212, the main zone of stability), simo-fig5-row{1..4}.png (p. 215, data 1–4:
#   left (ẋ2, ẏ2), right (ẋ3, ẏ3)), simo-fig6.png (p. 216, data 5, the fun torus).
# Crops: the figure's window on the page (fractions of the page height, read off 60 dpi renders),
# trimmed to the dark pixels; fig. 5 is split into its four rows at the white gaps between them.

import os, subprocess, tempfile
from PIL import Image

PDF = os.path.expanduser("~/Downloads/Simo_Eight.pdf")
OUT = os.path.join(os.path.dirname(__file__), "../../../output/eight-section/survey/demo")
DPI = 200
os.makedirs(OUT, exist_ok=True)
tmp = tempfile.mkdtemp()


def page(n):
    subprocess.run(["pdftoppm", "-f", str(n), "-l", str(n), "-r", str(DPI), "-gray", "-png", PDF, f"{tmp}/p"], check=True)
    name = next(f for f in os.listdir(tmp) if f.startswith("p-") and f.endswith(f"{n:02d}.png") or f == f"p-{n}.png")
    return Image.open(f"{tmp}/{name}").convert("L")


def trim(im, pad=12):
    dark = im.point(lambda v: 255 if v < 200 else 0)
    x0, y0, x1, y1 = dark.getbbox()
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def window(im, top, bottom, left=0.1, right=0.97):
    """A window of the page (fractions; the default sides skip the copyright note in the margin)."""
    return trim(im.crop((int(left * im.width), int(top * im.height), int(right * im.width), int(bottom * im.height))))


def rows(im, n):
    """Split at the n − 1 widest horizontal white gaps (ignoring gaps near the ends)."""
    w, h = im.size
    px = im.load()
    blank = [all(px[x, y] > 200 for x in range(0, w, 2)) for y in range(h)]
    gaps, y = [], 0
    while y < h:
        if blank[y]:
            y0 = y
            while y < h and blank[y]:
                y += 1
            if 0.08 * h < y0 and y < 0.92 * h:
                gaps.append((y - y0, (y0 + y) // 2))
        y += 1
    cuts = sorted(c for _, c in sorted(gaps, reverse=True)[: n - 1])
    edges = [0, *cuts, h]
    return [trim(im.crop((0, edges[i], w, edges[i + 1]))) for i in range(n)]


window(page(4), 0.09, 0.385).save(f"{OUT}/simo-fig2.png")
fig5 = window(page(7), 0.085, 0.765)
fig5.save(f"{OUT}/simo-fig5.png")
for i, r in enumerate(rows(fig5, 4), 1):
    r.save(f"{OUT}/simo-fig5-row{i}.png")
window(page(8), 0.095, 0.262).save(f"{OUT}/simo-fig6.png")
print("wrote", sorted(f for f in os.listdir(OUT) if f.startswith("simo-")))
