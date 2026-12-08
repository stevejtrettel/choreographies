# Trial of the paper's zoom figure (Steve 2026-12-07): one row per mass ratio, four panels left to right: the outer
# frame B with the night region's frame drawn in it, the night region with the next frame in it, and so on, each one
# zoom deeper (a grey placeholder while one is computing or not yet chosen). The whole discs, with B drawn on them, are
# separate prints and stay as they are in the paper.
# Page orientation: the panels are turned exactly as picture_paper_disc.py turns the whole disc, so they line up with
# it. A run-disc point at angle t goes to page angle 90 deg + SIGMA (t - theta13), theta13 the angle of the collision of
# paper bodies 1 and 3 in the run's disc (from the paper disc's .txt; SIGMA = +1 for both rows here, no flip): a turn
# by ALPHA = 90 - theta13 degrees (equal masses -90, a quarter turn clockwise; 1:2:2 run as 2,2,1: +41.81).
# Crops: every panel the same shape ASPECT (width / height on the page), upright on the page, inside out: the deepest
# panel is the largest such box inside its computed window (a run rectangle, so a turned rectangle on the page); each
# outer panel the largest such box inside its window that contains the next panel's box, as near the window's centre
# as that allows. The frame drawn in a panel is exactly the next panel's box.
#   python slop/escape-run/paper_zoom_figure.py      -> output/escape-engine/pictures/paper/zoom-figure-trial.png
#   FINAL=1 python slop/escape-run/paper_zoom_figure.py   -> .../paper/zoom-figure.png (no row labels: the paper's)
# Pictures as the zoom picker draws them (zoom_picker.draw: paper colours by (mass, body), faded by P; stable black).
import os, sys, math, importlib.util
import numpy as np
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(os.path.abspath(__file__))
sys.argv = [sys.argv[0], "none"]                       # zoom_picker builds no tiles for an unknown key
spec = importlib.util.spec_from_file_location("zp", os.path.join(here, "zoom_picker.py"))
zp = importlib.util.module_from_spec(spec); spec.loader.exec_module(zp)
Image.MAX_IMAGE_PIXELS = None
root = zp.root
ASPECT = float(os.environ.get("ASPECT", "1")); PW = 900; PH = round(PW / ASPECT); GAP = 30; MARGIN = 40; ROWGAP = 60; OVER = 2

def on_white(im):
    bg = Image.new("RGBA", im.size, "white"); bg.alpha_composite(im); return bg.convert("RGB")

def source(kind, *args):
    """(image, level, a_left, b_top): pixel (x, y) is the start (a_left + x, b_top - y) at that level."""
    if kind == "picture":
        name, L = args; return on_white(Image.open(os.path.join(root, "pictures", name + ".png")).convert("RGBA")), L, 0, 0
    masses, name, L = args
    im, aL, bT = zp.draw(masses, name); return on_white(im), L, aL, bT

def window(L, a0, a1, b0, b1):                         # a lattice window as a run u, v box (pixel edges)
    h = math.sqrt(2) / 2 ** L
    return ((a0 - .5) * h, (a1 + .5) * h, (b0 - .5) * h, (b1 + .5) * h)

class Turn:                                            # page (X, Y) = R(alpha) (u, v)
    def __init__(s, deg): s.c, s.s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    def page(s, u, v): return s.c * u - s.s * v, s.s * u + s.c * v
    def run(s, X, Y): return s.c * X + s.s * Y, -s.s * X + s.c * Y

def fit(T, D, inner=None):
    """Largest page-upright ASPECT box (X0, X1, Y0, Y1) inside the run box D, containing the page box inner."""
    u0, u1, v0, v1 = D; ac, as_ = abs(T.c), abs(T.s)
    def size(cu, cv):                                  # largest height at run centre (cu, cv): corners inside D
        return 2 * min(min(cu - u0, u1 - cu) / (ASPECT * ac + as_), min(cv - v0, v1 - cv) / (ASPECT * as_ + ac))
    def ok(X, Y, hgt):
        if hgt <= 0: return False
        if not inner: return True
        i0, i1, j0, j1 = inner
        return X - ASPECT * hgt / 2 <= i0 and X + ASPECT * hgt / 2 >= i1 and Y - hgt / 2 <= j0 and Y + hgt / 2 >= j1
    mid = ((u0 + u1) / 2, (v0 + v1) / 2); best = None
    lo_u, hi_u, lo_v, hi_v = u0, u1, v0, v1
    for _ in range(4):                                 # grid search over the centre, refined around the best
        for cu in np.linspace(lo_u, hi_u, 121):
            for cv in np.linspace(lo_v, hi_v, 121):
                if not (u0 < cu < u1 and v0 < cv < v1): continue
                X, Y = T.page(cu, cv); hgt = size(cu, cv)
                if not ok(X, Y, hgt): continue
                key = (round(hgt, 12), -math.hypot(cu - mid[0], cv - mid[1]))
                if best is None or key > best[0]: best = (key, cu, cv, hgt)
        assert best, "the inner frame does not fit"
        _, cu, cv, _ = best; du, dv = (hi_u - lo_u) / 60, (hi_v - lo_v) / 60
        lo_u, hi_u, lo_v, hi_v = cu - du, cu + du, cv - dv, cv + dv
    _, cu, cv, hgt = best; hgt *= 1 - 1e-9; X, Y = T.page(cu, cv)
    return (X - ASPECT * hgt / 2, X + ASPECT * hgt / 2, Y - hgt / 2, Y + hgt / 2)

def render(T, src, C):
    """The page box C of the source picture, turned to the page, PW x PH."""
    im, L, aL, bT = src; h = math.sqrt(2) / 2 ** L
    W, H = PW * OVER, PH * OVER; sx = (C[1] - C[0]) / W; sy = (C[3] - C[2]) / H
    # source pixel of output pixel (px, py): page X = C0 + (px + .5) sx, Y = C3 - (py + .5) sy; run (u, v) = T.run(X, Y);
    # x = u / h - aL + .5, y = bT - v / h + .5   (affine in px, py)
    ux, vx = T.run(sx, 0); uy, vy = T.run(0, -sy); u0, v0 = T.run(C[0] + .5 * sx, C[3] - .5 * sy)
    k = max(math.hypot(ux, vx), math.hypot(uy, vy)) / h          # source pixels per (oversampled) output pixel
    corners = [T.run(X, Y) for X in (C[0], C[1]) for Y in (C[2], C[3])]
    xs = [u / h - aL + .5 for u, _ in corners]; ys = [bT - v / h + .5 for _, v in corners]
    x0, y0 = max(0, int(min(xs)) - 4), max(0, int(min(ys)) - 4)
    x1, y1 = min(im.width, int(max(xs)) + 5), min(im.height, int(max(ys)) + 5)
    sub = im.crop((x0, y0, x1, y1))
    if k > 1: sub = sub.resize((max(1, round(sub.width / k)), max(1, round(sub.height / k))), Image.LANCZOS)   # shrink first
    fx, fy = sub.width / (x1 - x0), sub.height / (y1 - y0)
    a = (ux / h * fx, uy / h * fx, ((u0 / h - aL + .5) - x0) * fx)
    d = (-vx / h * fy, -vy / h * fy, ((bT - v0 / h + .5) - y0) * fy)
    out = sub.transform((W, H), Image.AFFINE, (*a, *d), resample=Image.BICUBIC, fillcolor=(255, 255, 255))
    return out.resize((PW, PH), Image.LANCZOS)

def frame(panel, C, inner):
    d = ImageDraw.Draw(panel); sx = PW / (C[1] - C[0]); sy = PH / (C[3] - C[2])
    r = [(inner[0] - C[0]) * sx, (C[3] - inner[3]) * sy, (inner[1] - C[0]) * sx, (C[3] - inner[2]) * sy]
    d.rectangle(r, outline="white", width=11); d.rectangle(r, outline=(16, 19, 26), width=5)   # thickened (Steve)

def font(size):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, size)
        except OSError: pass
    return ImageFont.load_default()

def placeholder(text):
    p = Image.new("RGB", (PW, PH), (236, 236, 234)); d = ImageDraw.Draw(p)
    d.text((PW / 2, PH / 2), text, fill=(90, 90, 90), anchor="mm", font=font(30)); return p

ROWS = [   # label, page turn ALPHA (degrees); panels outer -> deepest: (source or None, window (level, a0, a1, b0, b1) or None, placeholder)
    ("Equal masses 1:1:1", 90 - 180.0, [               # theta13 of escape-disc-1-1-1-*.txt
        (("picture", "adaptive-wedge14f-stretch-white-paper", 14), (14, 9209, 13014, -8521, -3116), None),
        (("reasons", (1, 1, 1), "region-E1-equal", 15), (15, 21124, 22582, -11930, -10164), None),
        (("reasons", (1, 1, 1), "region-E1z-equal", 17), (17, 87944, 88839, -41984, -40817), None),
        (("reasons", (1, 1, 1), "region-E1z2-equal", 20), (20, 705788, 706874, -332222, -331412), None),
    ]),
    ("1:2:2", 90 - 48.1897, [                          # theta13 of escape-disc-1-2-2-*.txt (run as 2,2,1)
        (("reasons", (2, 2, 1), "region-B-1-2-2", 11), (11, -1052, -72, -1370, -90), None),
        (("reasons", (2, 2, 1), "region-S-1-2-2", 13), (13, -3312, -2184, -3672, -2256), None),
        (("reasons", (2, 2, 1), "region-S2-1-2-2", 16), (16, -23800, -22864, -25400, -24072), None),
        (("reasons", (2, 2, 1), "region-S3-1-2-2", 19), (19, -186796, -185995, -198804, -198003), None),
    ]),
]

if __name__ == "__main__":
    FINAL = os.environ.get("FINAL") == "1"               # the paper's version (Steve 2026-12-07): no row labels, rows GAP apart
    LAB, RG = (0, GAP) if FINAL else (40, ROWGAP)
    N = max(len(p) for _, _, p in ROWS)
    W = 2 * MARGIN + N * PW + (N - 1) * GAP; H = 2 * MARGIN + len(ROWS) * (PH + LAB) + (len(ROWS) - 1) * RG
    sheet = Image.new("RGB", (W, H), "white"); dr = ImageDraw.Draw(sheet)
    for r, (label, alpha, panels) in enumerate(ROWS):
        T = Turn(alpha); n = len(panels); crops = [None] * n
        for i in reversed(range(n)):
            if panels[i][1]: crops[i] = fit(T, window(*panels[i][1]), crops[i + 1] if i < n - 1 else None)
        y = MARGIN + r * (PH + LAB + RG)
        if not FINAL: dr.text((MARGIN, y), f"{label}  (turned {alpha:+.2f} degrees, as the paper's disc)", fill=(16, 19, 26), font=font(30))
        for i, (src, win, ph) in enumerate(panels):
            p = placeholder(ph) if src is None else render(T, source(src[0], *src[1:]), crops[i])
            if i < n - 1 and crops[i + 1]: frame(p, crops[i], crops[i + 1])
            sheet.paste(p, (MARGIN + i * (PW + GAP), y + LAB))
            if crops[i]:
                X0, X1, Y0, Y1 = crops[i]; L = win[0]; h = math.sqrt(2) / 2 ** L
                print(f"{label} panel {i + 1}: page box {(X1 - X0) / h:.0f} points of level {L} across"
                      + (f", {(X1 - X0) / (crops[i + 1][1] - crops[i + 1][0]):.1f}x the next" if i < n - 1 and crops[i + 1] else ""))
    out = os.path.join(root, "pictures", "paper", ("zoom-figure" if FINAL else "zoom-figure-trial") + ("" if ASPECT == 1 else f"-aspect-{ASPECT:g}") + ".png"); os.makedirs(os.path.dirname(out), exist_ok=True)
    sheet.save(out); print(out, sheet.size)
