# Tiles for the zoom picker page (Steve, 2026-12-07: pick "beautifully complicated" regions for 3-level zoom panels).
#   python slop/escape-run/zoom_picker.py [map key ...]      (default: all maps below)
# -> output/escape-engine/zoom-picker/tiles/<key>/<z>/<x>_<y>.webp and maps.json (picture size, level, origin).
# Each picture is in the run's own coordinates, one pixel per lattice point of its level: pixel (x, y) is the start
# (a, b) = (a_left + x, b_top - y) at that level, u = sqrt(2) a / 2^level, v likewise (u right, v up).
# Disc maps are drawn from their reason maps (reason_map.py .npz): an escape in its body's paper colour (lightest body
# blue, second green, heaviest orange, as picture_paper_disc.py) faded toward white by stretch_brightness(P); stable
# (code 7) and skipped island interior (9) black; everything else (chaotic, undecided, failed) white; outside the
# domain transparent. Equal masses: the existing level-14 wedge picture adaptive-wedge14f-stretch-white.png.
# Pyramid: 2048-px tiles; zoom z = Z is one pixel per lattice point, each step down halves (Leaflet CRS.Simple).
import os, sys, json, math
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, "..", "escape-engine-experiments"))
from palette import stretch_brightness
Image.MAX_IMAGE_PIXELS = None
root = os.path.join(here, "..", "..", "output", "escape-engine")
out = os.path.join(root, "zoom-picker"); T = 2048

MAPS = [   # key, title, masses (run's body order), reason map or picture, level
    ("1-1-1", "Equal masses 1:1:1", (1, 1, 1), "picture:adaptive-wedge14f-stretch-white-paper", 14),
    ("1-1-2", "1:1:2", (1, 1, 2), "1-1-2-level-11", 11),
    ("1-2-2", "1:2:2 (run as 2:2:1)", (2, 2, 1), "2-2-1-level-10", 10),
    ("2-3-4", "2:3:4", (2, 3, 4), "2-3-4-level-10", 10),
    ("1-2-4", "1:2:4", (1, 2, 4), "1-2-4-level-10", 10),
    ("1-1.1-1.21", "1:1.1:1.21", (1, 1.1, 1.21), "1-1.1-1.21-level-10", 10),
    # the night regions (queue_regions.sh): rectangles at a finer level, each its own map
    ("E1-equal", "Region E1, equal masses, level 15", (1, 1, 1), "region-E1-equal", 15),
    ("E2-equal", "Region E2, equal masses, level 15", (1, 1, 1), "region-E2-equal", 15),
    ("E3-equal", "Region E3, equal masses, level 15", (1, 1, 1), "region-E3-equal", 15),
    ("S-1-2-2", "Region S, 1:2:2, level 13", (2, 2, 1), "region-S-1-2-2", 13),
    ("X-2-3-4", "Region X, 2:3:4, level 13", (2, 3, 4), "region-X-2-3-4", 13),
    # the paper figure's third panels (queue_paper.sh), to draw the fourth inside
    ("S2-1-2-2", "S2 in region S, 1:2:2, level 16", (2, 2, 1), "region-S2-1-2-2", 16),
    ("E1z-equal", "E1z in region E1, equal masses, level 17", (1, 1, 1), "region-E1z-equal", 17),
    # the same, turned as the paper's discs (paper_zoom_figure.py), to draw the fourth frames page-upright
    ("S2-page", "S2, 1:2:2, as on the paper's page", (2, 2, 1), "region-S2-1-2-2", 16, 90 - 48.1897),
    ("E1z-page", "E1z, equal masses, as on the paper's page", (1, 1, 1), "region-E1z-equal", 17, 90 - 180.0),
]

def turned(im, aL, bT, deg):
    """The picture turned by deg (page = R(deg) run), one pixel per lattice unit; returns it and its page origin
    (X_left, Y_top) in lattice units: pixel (x, y) covers the page point (X_left + x + .5, Y_top - y - .5)."""
    c, s_ = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    W, H = im.size; xs, ys = [], []
    for a in (aL - .5, aL + W - .5):
        for b in (bT + .5, bT - H + .5):
            xs.append(c * a - s_ * b); ys.append(s_ * a + c * b)
    XL, YT = math.floor(min(xs)), math.ceil(max(ys)); OW, OH = math.ceil(max(xs)) - XL, YT - math.floor(min(ys))
    # output (px, py) -> page (XL + px + .5, YT - py - .5) -> run a = c X + s Y, b = -s X + c Y -> source (a - aL + .5, bT - b + .5)
    A = (c, -s_, c * (XL + .5) + s_ * (YT - .5) - aL + .5)
    D = (s_, c, bT - (-s_ * (XL + .5) + c * (YT - .5)) + .5)
    return im.transform((OW, OH), Image.AFFINE, (*A, *D), resample=Image.BICUBIC, fillcolor=(0, 0, 0, 0)), XL, YT


def draw(masses, name):
    z = np.load(os.path.join(root, "reasons", name + ".npz"))
    code, body, P = z["code"], z["body"], z["P"]; a0, b0 = int(z["a0"]), int(z["b0"])
    light, mid, heavy = sorted(range(3), key=lambda i: (masses[i], i))
    col = np.zeros((4, 3), np.float32)
    col[light + 1] = (0x2a, 0x78, 0xd6); col[mid + 1] = (0x1b, 0xaf, 0x7a); col[heavy + 1] = (0xeb, 0x68, 0x34)
    rgba = np.full(code.shape + (4,), 255, np.uint8)
    esc = body > 0
    br = stretch_brightness(np.where(esc, P, 1.0))[..., None]
    rgba[..., :3] = np.where(esc[..., None], 255 - (255 - col[body]) * br, 255).astype(np.uint8)
    rgba[(code == 7) | (code == 9), :3] = 0x14
    rgba[code == 0, 3] = 0
    rgba = rgba[::-1]                                      # v up: top row is the largest b
    im = Image.fromarray(rgba, "RGBA"); x0, y0, x1, y1 = im.getchannel("A").getbbox()   # crop to the data
    return im.crop((x0, y0, x1, y1)), a0 + x0, b0 + code.shape[0] - 1 - y0

def tiles(key, im):
    W, H = im.size; Z = max(0, math.ceil(math.log2(max(W, H) / T))); n = 0
    for zl in range(Z, -1, -1):
        s = 2 ** (Z - zl); img = im if s == 1 else im.resize((math.ceil(W / s), math.ceil(H / s)), Image.LANCZOS)
        d = os.path.join(out, "tiles", key, str(zl)); os.makedirs(d, exist_ok=True)
        for x in range(math.ceil(img.size[0] / T)):
            for y in range(math.ceil(img.size[1] / T)):
                img.crop((x * T, y * T, (x + 1) * T, (y + 1) * T)).save(os.path.join(d, f"{x}_{y}.webp"), quality=82, method=5)
                n += 1
    return Z, n

meta_path = os.path.join(out, "maps.json")
meta = {m["key"]: m for m in json.load(open(meta_path))} if os.path.exists(meta_path) else {}
want = sys.argv[1:] or [m[0] for m in MAPS]
for key, title, masses, src, L, *turn in MAPS:
    if key not in want: continue
    if src.startswith("picture:"):
        im = Image.open(os.path.join(root, "pictures", src[8:] + ".png")).convert("RGBA")
        aL, bT = 0, 0                                      # sheet-wedge14f.txt: tile A1 is level-11 a 0..128, b -128..0
    else:
        if not os.path.exists(os.path.join(root, "reasons", src + ".npz")): print("missing", src); continue
        im, aL, bT = draw(masses, src)
    extra = {}
    if turn:                                               # page-oriented: a_left, b_top kept for the run window
        im, XL, YT = turned(im, aL, bT, turn[0]); extra = dict(turn=turn[0], X_left=XL, Y_top=YT)
    Z, n = tiles(key, im)
    meta[key] = dict(key=key, title=title, level=L, W=im.size[0], H=im.size[1], a_left=aL, b_top=bT, Z=Z, tile=T, source=src, **extra)
    print(f"{key}: {im.size[0]} x {im.size[1]} px, level {L}, zooms 0..{Z}, {n} tiles", flush=True)
order = [m[0] for m in MAPS]
json.dump(sorted(meta.values(), key=lambda m: order.index(m["key"])), open(meta_path, "w"), indent=1)
