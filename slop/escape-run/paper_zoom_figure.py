# Trial of the paper's zoom figure, print 2 (Steve 2026-12-07): one row per mass ratio, four panels left to right:
# the outer frame B with the night region's frame drawn in it, the night region with the next frame in it, and so on,
# each one zoom deeper (a grey placeholder while one is computing or not yet chosen). The whole disc with B on it is
# a separate print. Every panel is cropped to the same shape ASPECT
# (width / height in u, v), inside out: the deepest panel is the largest ASPECT box centred in its data; each outer
# panel is the largest ASPECT box in its data that contains the next panel's box, as near its data's centre as that
# allows. The frame drawn in a panel is exactly the next panel's crop, so the nesting is true to the data.
#   python slop/escape-run/paper_zoom_figure.py      -> output/escape-engine/pictures/paper/zoom-figure-trial.png
# Pictures as the zoom picker draws them (zoom_picker.draw: body colours by mass rank, faded by P; stable black).
import os, sys, math, importlib.util
import numpy as np
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(os.path.abspath(__file__))
sys.argv = [sys.argv[0], "none"]                       # zoom_picker builds no tiles for an unknown key
spec = importlib.util.spec_from_file_location("zp", os.path.join(here, "zoom_picker.py"))
zp = importlib.util.module_from_spec(spec); spec.loader.exec_module(zp)
Image.MAX_IMAGE_PIXELS = None
root = zp.root
ASPECT = 0.75; PW = 900; PH = round(PW / ASPECT); GAP = 36; MARGIN = 40; ROWGAP = 70

def on_white(im):
    bg = Image.new("RGBA", im.size, "white"); bg.alpha_composite(im); return bg.convert("RGB")

def source(kind, *args):
    """(image, level, a_left, b_top): pixel (x, y) is the start (a_left + x, b_top - y) at that level."""
    if kind == "picture":
        name, L = args; return on_white(Image.open(os.path.join(root, "pictures", name + ".png")).convert("RGBA")), L, 0, 0
    masses, name, L = args
    im, aL, bT = zp.draw(masses, name); return on_white(im), L, aL, bT

def box(L, a0, a1, b0, b1):                            # a lattice window as a u, v box (pixel edges)
    h = math.sqrt(2) / 2 ** L
    return ((a0 - .5) * h, (a1 + .5) * h, (b0 - .5) * h, (b1 + .5) * h)

def fit(D, inner=None):
    """Largest ASPECT box inside D containing inner (if given), as centred in D as possible."""
    u0, u1, v0, v1 = D; w, h = u1 - u0, v1 - v0
    if w / h > ASPECT: w = h * ASPECT
    else: h = w / ASPECT
    cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
    if inner:
        i0, i1, j0, j1 = inner
        assert i1 - i0 <= w and j1 - j0 <= h, "the inner frame does not fit"
        cu = min(max(cu, i1 - w / 2), i0 + w / 2); cv = min(max(cv, j1 - h / 2), j0 + h / 2)
    cu = min(max(cu, u0 + w / 2), u1 - w / 2); cv = min(max(cv, v0 + h / 2), v1 - h / 2)
    return (cu - w / 2, cu + w / 2, cv - h / 2, cv + h / 2)

def render(src, C):
    im, L, aL, bT = src; h = math.sqrt(2) / 2 ** L
    x0, x1 = C[0] / h - aL + .5, C[1] / h - aL + .5; y0, y1 = bT - C[3] / h + .5, bT - C[2] / h + .5
    c = lambda x, m: min(max(x, 0), m)                 # rounding at the data's edge
    return im.resize((PW, PH), Image.LANCZOS, box=(c(x0, im.width), c(y0, im.height), c(x1, im.width), c(y1, im.height)))

def frame(panel, C, inner):
    d = ImageDraw.Draw(panel); sx = PW / (C[1] - C[0]); sy = PH / (C[3] - C[2])
    r = [(inner[0] - C[0]) * sx, (C[3] - inner[3]) * sy, (inner[1] - C[0]) * sx, (C[3] - inner[2]) * sy]
    d.rectangle(r, outline="white", width=7); d.rectangle(r, outline=(16, 19, 26), width=3)

def placeholder(text):
    p = Image.new("RGB", (PW, PH), (236, 236, 234)); d = ImageDraw.Draw(p)
    d.text((PW / 2, PH / 2), text, fill=(90, 90, 90), anchor="mm", font=font(30)); return p

def font(size):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, size)
        except OSError: pass
    return ImageFont.load_default()

ROWS = [   # label; panels outer -> deepest: (source or None, data window as (level, a0, a1, b0, b1), placeholder text)
    ("Equal masses 1:1:1", [
        (("picture", "adaptive-wedge14f-stretch-white-paper", 14), (14, 9209, 13014, -8521, -3116), None),
        (("reasons", (1, 1, 1), "region-E1-equal", 15), (15, 21124, 22582, -11930, -10164), None),
        (None, (17, 87944, 88839, -41984, -40817), "E1z, level 17: computing"),
        (None, None, "fourth zoom: frame to draw in E1z"),
    ]),
    ("1:2:2", [
        (("reasons", (2, 2, 1), "2-2-1-level-10", 10), (10, -526, -36, -685, -45), None),     # level 11 run queued
        (("reasons", (2, 2, 1), "region-S-1-2-2", 13), (13, -3312, -2184, -3672, -2256), None),
        (("reasons", (2, 2, 1), "region-S2-1-2-2", 16), (16, -23800, -22864, -25400, -24072), None),
        (None, None, "fourth zoom: frame to draw in S2"),
    ]),
]

N = max(len(p) for _, p in ROWS)
W = 2 * MARGIN + N * PW + (N - 1) * GAP; H = 2 * MARGIN + len(ROWS) * (PH + 40) + (len(ROWS) - 1) * ROWGAP
sheet = Image.new("RGB", (W, H), "white"); dr = ImageDraw.Draw(sheet)
for r, (label, panels) in enumerate(ROWS):
    n = len(panels); crops = [None] * n
    for i in reversed(range(n)):
        crops[i] = fit(box(*panels[i][1]), crops[i + 1] if i < n - 1 else None) if panels[i][1] else None
    y = MARGIN + r * (PH + 40 + ROWGAP)
    dr.text((MARGIN, y), label, fill=(16, 19, 26), font=font(30))
    for i, (src, win, ph) in enumerate(panels):
        p = placeholder(ph) if src is None else render(source(src[0], *src[1:]), crops[i])
        if i < n - 1 and crops[i + 1]: frame(p, crops[i], crops[i + 1])
        sheet.paste(p, (MARGIN + i * (PW + GAP), y + 40))
        if not crops[i]: continue
        u0, u1, v0, v1 = crops[i]
        print(f"{label} panel {i + 1}: u {u0:+.5f}..{u1:+.5f}, v {v0:+.5f}..{v1:+.5f}, width {u1 - u0:.4g}"
              + (f", {(crops[i][1] - crops[i][0]) / (crops[i + 1][1] - crops[i + 1][0]):.1f}x the next" if i < n - 1 and crops[i + 1] else ""))
out = os.path.join(root, "pictures", "paper", "zoom-figure-trial.png"); os.makedirs(os.path.dirname(out), exist_ok=True)
sheet.save(out); print(out, sheet.size)
