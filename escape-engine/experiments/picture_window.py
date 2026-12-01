# Picture of a window that was subdivided deeper than the whole wedge, and its coloured area by level.
#   python escape-engine/experiments/picture_window.py <name> <base> <wedge target> <target> a0 a1 b0 b1
#   window in base-level coordinates (as given to adaptive_extend.jl). Points come from wedge-double.txt (to the
#   base), adaptive-wedge/ (base+1 .. wedge target) and adaptive-<name>/ (above).
#   -> output/escape-engine/pictures/window-<name>.png   one pixel per point of the target level
# Colour = decided (body 1 blue, 2 red-orange, 3 green); black = not decided. Each pixel shows the finest computed
# point at or up-left of it. Prints the share of the window's area in coloured finished cells, by level.
import sys, os, math
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
from palette import for_masses, masses_in, stretch_brightness

COL, _ = for_masses(masses_in(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine", "runs", os.environ.get("PICTURE_BASE", "wedge-double.txt"))))      # colours by mass rank
name = sys.argv[1]; base, wt, target = map(int, sys.argv[2:5]); a0, a1, b0, b1 = map(int, sys.argv[5:9])
here = os.path.dirname(os.path.abspath(__file__))
runs = os.path.join(here, "..", "..", "output", "escape-engine", "runs")
pics = os.path.join(here, "..", "..", "output", "escape-engine", "pictures")
k = 2 ** (target - base); W = (a1 - a0) * k; H = (b1 - b0) * k
full = np.full((H, W), -1, dtype=np.int8)
lev = np.zeros((H, W), dtype=np.int8)                    # the level of the sample shown at each pixel (for the dimmed picture)
Pmap = np.full((H, W), np.inf, dtype=np.float32)         # P of the sample shown: grid spacing of its level x its sideways stretch

def draw(path, maxlevel):
    pts = {}; side = {}
    with open(path, encoding="utf8") as f:
        for line in f:
            if line.startswith("#"): continue
            c = line.split()
            if len(c) < 21: continue
            l = int(c[0])
            if l > maxlevel: continue
            s = 2 ** (target - l)
            x = int(c[1]) * s - a0 * k; y = -int(c[2]) * s - (-b1) * k        # y grows as b falls; top row is b = b1
            if 0 <= x < W and 0 <= y < H:
                pts.setdefault(l, []).append((x, y, int(c[4]) if c[3] == "escaped" else 0))
                side.setdefault(l, []).append(float(c[13]) if c[13] != "NaN" else float("inf"))
    for l in sorted(pts):
        s = 2 ** (target - l); p = np.array(pts[l]); P = (math.sqrt(2) / 2 ** l * np.array(side[l])).astype(np.float32)
        for dy in range(s):
            for dx in range(s):
                yy = p[:, 1] + dy; xx = p[:, 0] + dx; ok = (yy < H) & (xx < W)
                full[yy[ok], xx[ok]] = p[ok, 2]; lev[yy[ok], xx[ok]] = l; Pmap[yy[ok], xx[ok]] = P[ok]
        print(f"level {l}: {len(p)} points in the window")

draw(os.path.join(runs, os.environ.get("PICTURE_BASE", "wedge-double.txt")), base)      # PICTURE_BASE: another uniform base, e.g. masses-1-1-2/base.txt
for l in range(base + 1, wt + 1): draw(os.path.join(runs, "adaptive-wedge", f"level-{l}.txt"), l)
for l in range(wt + 1, target + 1): draw(os.path.join(runs, f"adaptive-{name}", f"level-{l}.txt"), l)
img = np.full((H, W, 3), 255, dtype=np.uint8); inside = full >= 0; img[inside] = COL[full[inside]]
Image.fromarray(img).save(os.path.join(pics, f"window-{name}.png"))
Image.fromarray(img).resize((W // 4, H // 4), Image.BOX).save(os.path.join(pics, f"window-{name}-quarter.png"))
print("picture", W, "x", H)

# the dimmed picture: each block darker the coarser its sample; cells the rule finished with a colour at full brightness
for l in range(base, target + 1):
    for d in (["adaptive-wedge"] if l < wt else []) + [f"adaptive-{name}"]:
        p = os.path.join(runs, d, f"finished-{l}.txt")
        if not os.path.exists(p) or os.path.getsize(p) == 0: continue
        c = np.loadtxt(p, dtype=np.int64, ndmin=2); s = 2 ** (target - l)
        x0 = c[:, 0] * s - a0 * k; y0 = -(c[:, 1] + 1) * s - (-b1) * k
        for dy in range(s):
            for dx in range(s):
                yy = y0 + dy; xx = x0 + dx; ok = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W)
                lev[yy[ok], xx[ok]] = target
short = np.clip(target - lev, 0, 3); bright = np.array([1.0, 0.72, 0.50, 0.30], dtype=np.float32)[short]      # a visual choice only
dim = (img.astype(np.float32) * np.where(inside, bright, 1.0)[..., None]).astype(np.uint8)
Image.fromarray(dim).save(os.path.join(pics, f"window-{name}-dim.png"))

# coloured area by level: the wedge run's finished cells below its target, the window run's from there on
total = 0.0
for l in range(base, target + 1):
    d = "adaptive-wedge" if l < wt else f"adaptive-{name}"
    p = os.path.join(runs, d, f"finished-{l}.txt")
    if not os.path.exists(p) or os.path.getsize(p) == 0: continue
    c = np.loadtxt(p, dtype=np.int64, ndmin=2); s = 2 ** (l - base)
    inwin = (c[:, 0] >= a0 * s) & (c[:, 0] < a1 * s) & (c[:, 1] >= b0 * s) & (c[:, 1] < b1 * s)
    share = inwin.sum() / 4.0 ** (l - base) / ((a1 - a0) * (b1 - b0)); total += share
    print(f"level {l}: {int(inwin.sum())} coloured cells in the window, {100 * share:.2f}% of its area, running total {100 * total:.2f}%")
print(f"decided points among the finest shown: {100 * (full > 0).mean():.1f}% of pixels coloured")

# the picture dimmed by the stretch: a decided point is at full colour when its own sideways stretch says the
# structure it sits in is wider than the grid there, and dark when it is narrower. P = spacing x sideways stretch;
# measured on uniform data (resolved-10.txt): neighbours agree for 92% of points with P < 0.01, 70% for 0.03-0.1,
# 46% for 0.1-0.3, 10% for 0.3-1, 2.5% for 1-3. Brightness: 1 for P <= 0.1, falling evenly in log P to 0.22 at
# P >= 1 (the two ends are where agreement is mostly kept and mostly lost; the curve between is a visual choice).
# Cells the rule finished with a colour (all corners resolved) are at full brightness.
bs = stretch_brightness(Pmap)                            # the curve is in palette.py
verified = np.zeros((H, W), dtype=bool)
for l in range(base, target + 1):
    for d in (["adaptive-wedge"] if l < wt else []) + [f"adaptive-{name}"]:
        p = os.path.join(runs, d, f"finished-{l}.txt")
        if not os.path.exists(p) or os.path.getsize(p) == 0: continue
        c = np.loadtxt(p, dtype=np.int64, ndmin=2); s = 2 ** (target - l)
        x0 = c[:, 0] * s - a0 * k; y0 = -(c[:, 1] + 1) * s - (-b1) * k
        for dy in range(s):
            for dx in range(s):
                yy = y0 + dy; xx = x0 + dx; ok = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W)
                verified[yy[ok], xx[ok]] = True
bs[verified] = 1.0
sp = (img.astype(np.float32) * np.where(inside, bs, 1.0)[..., None]).astype(np.uint8)
Image.fromarray(sp).save(os.path.join(pics, f"window-{name}-stretch.png"))
dec = full > 0
print(f"decided pixels at full colour {100 * ((bs >= 0.999) & dec).sum() / max(1, dec.sum()):.1f}%, at the dark end {100 * ((bs <= bs.min() + 1e-3) & dec).sum() / max(1, dec.sum()):.1f}%")
