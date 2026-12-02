# Runs beside the uniform truth, as one picture: a panel per run, then the truth.
#   python escape-engine/experiments/compare_panels.py <truth itinerary name> <output name> <scale> <label>=<runs file or dir>[+<more>] ...
#   e.g. ... truth-1-1-2-2 follow-1-1-2 3 "cell by cell=masses-1-1-2/base.txt+adaptive-rule-1-1-2-plain-2" ...
# Each run's panel shows, at every point of the truth's grid, the finest point that run computed at or up-left of
# it (blocks); the truth panel shows every point. Colours: palette.py.
#   -> output/escape-engine/pictures/<output name>.png
import sys, os, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from palette import COL
name, out, S = sys.argv[1], sys.argv[2], int(sys.argv[3])
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
rows = []
for line in open(os.path.join(root, "experiments", f"itinerary-{name}.txt"), encoding="utf8"):
    c = line.split()
    if len(c) < 9 or line.startswith("#"): continue
    rows.append((int(c[0]), int(c[1]), int(c[2]), int(c[4]) if c[3] == "escaped" else 0))
L = max(r[0] for r in rows); rows = [(r[1] * 2 ** (L - r[0]), r[2] * 2 ** (L - r[0]), r[3]) for r in rows]
a0 = min(r[0] for r in rows); b1 = max(r[1] for r in rows); W = max(r[0] for r in rows) - a0 + 1; H = b1 - min(r[1] for r in rows) + 1
truth = np.zeros((H, W), dtype=np.int8)
for a, b, body in rows: truth[b1 - b, a - a0] = body
def panel(spec):
    files = []
    for p in spec.split("+"):
        p = os.path.join(root, "runs", p)
        files += sorted(glob.glob(os.path.join(p, "level-*.txt"))) if os.path.isdir(p) else [p]
    pts = {}
    for f in files:
        for line in open(f, encoding="utf8"):
            if line.startswith("#"): continue
            c = line.split()
            if len(c) < 21: continue
            l = int(c[0])
            if l > L: continue
            s = 2 ** (L - l); x = int(c[1]) * s - a0; y = b1 - int(c[2]) * s
            if -s < x < W and -s < y < H: pts.setdefault(l, []).append((x, y, int(c[4]) if c[3] == "escaped" else 0))
    g = np.zeros((H, W), dtype=np.int8)
    for l in sorted(pts):
        s = 2 ** (L - l)
        for x, y, k in pts[l]: g[max(y, 0):y + s, max(x, 0):x + s] = k
    return g
panels = [(lab, panel(spec)) for lab, spec in (a.split("=", 1) for a in sys.argv[4:])] + [("truth: every point", truth)]
try: font = ImageFont.truetype("arial.ttf", 22)
except Exception: font = ImageFont.load_default()
w, h = W * S, H * S; sheet = Image.new("RGB", (len(panels) * (w + 16) - 16, h + 40), (255, 255, 255)); d = ImageDraw.Draw(sheet)
for i, (lab, g) in enumerate(panels):
    sheet.paste(Image.fromarray(COL[g]).resize((w, h), Image.NEAREST), (i * (w + 16), 40)); d.text((i * (w + 16) + 4, 6), lab, fill=(0, 0, 0), font=font)
sheet.save(os.path.join(root, "pictures", out + ".png")); print(sheet.size)
