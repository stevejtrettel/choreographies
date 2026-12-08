# The level-15 island-A sweep pictures (picture_sweep.py: the escape picture and the reason map) redrawn in the
# Agekyan-Anosova domain D (Steve 2026-12-07). D: farthest pair at (-1/2, 0) and (1/2, 0), the third body at (x, y),
# x >= 0, y >= 0, (x + 1/2)^2 + y^2 <= 1; the map D -> disc as export_anosova.py (mass-weighted shape coordinates).
# Roles: of the six, only body 2 (mass 3) at the left end, body 3 (mass 4) at the right, body 1 (mass 2) over D holds
# the sweep's window (checked on a grid of D: the other five never reach it); it lies at the bottom of D, against the
# collinear edge y = 0. This is the mirror of export_anosova.py's convention (heaviest left), where the island falls at
# x < 0, outside D: flip left-right to match it.
# Each pixel of D shows the nearest lattice point's pixel of the source picture; no start recomputed. K (pixels per
# unit of D) so that a pixel step is at most one lattice spacing on 90% of the window's points.
# Also clipped (Steve 2026-12-07): the largest axis-aligned rectangle of the box in which every pixel has data (in D,
# in the window, and not outside the start domain: reason map colour 0), -clip.png.
#   python slop/escape-run/picture_sweep_anosova.py [K]
# -> pictures/2-3-4-sweep-15-anosova-{paper,reasons}.png (box of D around the window), 2-3-4-sweep-15-anosova-whole.png
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
raw = [2, 3, 4]; M = [x * 3 / sum(raw) for x in raw]; m1, m2, m3 = M
mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
LEFT, RIGHT, IN = 1, 2, 0
L = 15; h = math.sqrt(2) / 2 ** L; a0, a1, b0, b1 = -18944, -15872, 25600, 28928
SRC = {"paper": os.path.join(root, "pictures", "2-3-4-sweep-15-paper.png"),
       "reasons": os.path.join(root, "reasons", "2-3-4-sweep-15.png")}
OUTSIDE = np.array([236, 236, 236], np.uint8)          # D points outside the sweep's window

def disc(T):                                           # D point(s) -> run disc (u, v), as export_anosova.weighted_point
    q = [None] * 3; q[LEFT] = np.full(T.shape, -0.5 + 0j); q[RIGHT] = np.full(T.shape, 0.5 + 0j); q[IN] = T
    Z1 = math.sqrt(mu1) * (q[0] - q[1]); Z2 = math.sqrt(mu2) * (q[2] - (m1 * q[0] + m2 * q[1]) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi

def in_window(u, v):
    a, b = u / h, v / h; return (a >= a0 - .5) & (a <= a1 + .5) & (b >= b0 - .5) & (b <= b1 + .5)

# the window's extent in D and the stretch there
xs, ys = np.meshgrid(np.linspace(0, 0.5, 2500), np.linspace(0, 0.2, 2000)); T = (xs + 1j * ys)[(xs + .5) ** 2 + ys ** 2 <= 1]
u, v = disc(T); T = T[in_window(u, v)]
x0, x1, y1 = T.real.min(), T.real.max(), T.imag.max(); pad = 0.04 * (x1 - x0)
X0, X1, Y0, Y1 = max(0, x0 - pad), x1 + pad, 0.0, y1 + pad     # the box of D drawn: down to the edge y = 0
g = 1e-7; S = T[::max(1, len(T) // 20000)]
u0, v0 = disc(S); ux, vx = disc(S + g); uy, vy = disc(S + 1j * g)
J = np.stack([np.stack([(ux - u0) / g, (uy - u0) / g], -1), np.stack([(vx - v0) / g, (vy - v0) / g], -1)], -2)
smax = np.linalg.svd(J, compute_uv=False)[:, 0] / h
print(f"window in D: x {x0:.4f}..{x1:.4f}, y 0..{y1:.4f}; lattice spacings per unit of D: "
      + ", ".join(f"{p}% {np.percentile(smax, p):.0f}" for p in (10, 50, 90, 99)))
K = int(sys.argv[1]) if len(sys.argv) > 1 else int(math.ceil(np.percentile(smax, 90) / 1000) * 1000)
Wd, Hd = int((X1 - X0) * K) + 1, int((Y1 - Y0) * K) + 1
print(f"K {K}: box x {X0:.4f}..{X1:.4f}, y {Y0:.4f}..{Y1:.4f}, {Wd} x {Hd} px")

src = {k: np.asarray(Image.open(p).convert("RGB")) for k, p in SRC.items()}
out = {k: np.empty((Hd, Wd, 3), np.uint8) for k in src}; valid = np.zeros((Hd, Wd), bool)
CH = 256
for r0 in range(0, Hd, CH):
    r = np.arange(r0, min(r0 + CH, Hd)); x, y = np.meshgrid(X0 + (np.arange(Wd) + .5) / K, Y1 - (r + .5) / K)
    inD = (x + .5) ** 2 + y ** 2 <= 1
    u, v = disc(x + 1j * y); a = np.rint(u / h).astype(np.int64); b = np.rint(v / h).astype(np.int64)
    ok = inD & (a >= a0) & (a <= a1) & (b >= b0) & (b <= b1)
    px = np.clip(a - a0, 0, a1 - a0); py = np.clip(b1 - b, 0, b1 - b0)
    for k in src:
        blk = np.where(ok[..., None], src[k][py, px], OUTSIDE[None, None, :]); blk[~inD] = 255; out[k][r0:r0 + len(r)] = blk
    valid[r0:r0 + len(r)] = ok & np.any(src["reasons"][py, px] != (225, 225, 225), axis=-1)
for k in out:
    p = os.path.join(root, "pictures", f"2-3-4-sweep-15-anosova-{k}.png"); Image.fromarray(out[k]).save(p, optimize=True)
    print(p, out[k].shape[1], "x", out[k].shape[0])

def largest_rectangle(m):                             # (area, top, left, bottom, right) of the largest all-True rectangle
    H, W = m.shape; hgt = np.zeros(W + 1, np.int64); best = (0, 0, 0, 0, 0)
    for r in range(H):
        hgt[:W] = np.where(m[r], hgt[:W] + 1, 0); hs = hgt.tolist(); st = []
        for c, x in enumerate(hs):
            start = c
            while st and st[-1][1] >= x:
                i, y = st.pop(); A = y * (c - i)
                if A > best[0]: best = (A, r - y + 1, i, r, c - 1)
                start = i
            st.append((start, x))
    return best
A, t, l, b_, r_ = largest_rectangle(valid)
print(f"largest rectangle with data everywhere: {r_ - l + 1} x {b_ - t + 1} px, D x {X0 + l / K:.5f}..{X0 + (r_ + 1) / K:.5f}, "
      f"y {Y1 - (b_ + 1) / K:.5f}..{Y1 - t / K:.5f}; {100 * A / valid.sum():.1f}% of the pixels with data")
for k in out:
    p = os.path.join(root, "pictures", f"2-3-4-sweep-15-anosova-{k}-clip.png"); Image.fromarray(out[k][t:b_ + 1, l:r_ + 1]).save(p, optimize=True); print(p)
CLIP = (X0 + l / K, X0 + (r_ + 1) / K, Y1 - (b_ + 1) / K, Y1 - t / K)
import json                                            # geometry, for marking starts on the clip (picture_section_pair.py)
json.dump(dict(K=K, X0=X0, Y1=Y1, top=int(t), left=int(l), bottom=int(b_), right=int(r_)),
          open(os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-clip.json"), "w"))

# the whole of D, with the box drawn and the window's footprint filled
KW = 1600; W2, H2 = KW // 2 + 1, int(KW * math.sqrt(3) / 2) + 1
x, y = np.meshgrid((np.arange(W2) + .5) / KW, (H2 - np.arange(H2) - .5) / KW); inD = (x + .5) ** 2 + y ** 2 <= 1
u, v = disc(x + 1j * y); foot = inD & in_window(u, v)
im = np.full((H2, W2, 3), 255, np.uint8); im[inD] = (225, 225, 225); im[foot] = (60, 60, 60)
W = Image.fromarray(im); d = ImageDraw.Draw(W)
d.arc([-1.5 * KW, H2 - KW, 0.5 * KW, H2 + KW], 270, 360, fill=(16, 19, 26), width=3)        # the arc (x + 1/2)^2 + y^2 = 1
d.line([0, H2 - 1, W2 - 1, H2 - 1], fill=(16, 19, 26), width=3); d.line([1, 0, 1, H2], fill=(16, 19, 26), width=3)
d.rectangle([X0 * KW, H2 - Y1 * KW, X1 * KW, H2 - Y0 * KW], outline=(200, 40, 40), width=3)
d.rectangle([CLIP[0] * KW, H2 - CLIP[3] * KW, CLIP[1] * KW, H2 - CLIP[2] * KW], outline=(40, 90, 200), width=2)
p = os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-whole.png"); W.save(p); print(p, W.size)
