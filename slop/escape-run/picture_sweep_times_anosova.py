# When each start of the island-A sweep (2:3:4, level 15) escaped, in the Agekyan-Anosova domain D, upright, P marked
# (Steve 2026-12-07: "a heat map of when each escaped"; "the pink was bounded at 10k, could we draw a bounded at 5k? 4k?").
# Escape time of a start: the main run (to 1000) or the 1e4 rerun if it escaped there (reasons/2-3-4-sweep-15.npz, t),
# else the free run's (to 2e4, a fresh run from t = 0 without derivatives; tile-k-free.txt). Free-run times are
# per-start untrusted (past the stretch limit; differ on other CPUs), their distribution per region is not.
# Stable starts (bound at 1e4, never chaotic) were not run past 1e4: taken as bound at 2e4 (marked in the legend).
# The skipped island interior is drawn black too (Steve 2026-12-07: "make the gray black").
#   python slop/escape-run/picture_sweep_times_anosova.py
# -> pictures/2-3-4-sweep-15-anosova-times{,-legend}.png (heat map), -bound.png (bound at T, six panels), -times.txt
import os, sys, glob, math, numpy as np
from PIL import Image, ImageDraw, ImageFont
Image.MAX_IMAGE_PIXELS = None
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, "..", "..", "output", "escape-engine")
F = os.path.join(root, "runs", "masses-2-3-4", "sweep-15-andrew", "island-A-2-3-4-sweep-15", "files")
z = np.load(os.path.join(root, "reasons", "2-3-4-sweep-15.npz")); code, t = z["code"], z["t"]
a0, b0 = int(z["a0"]), int(z["b0"]); H, W = code.shape; a1, b1 = a0 + W - 1, b0 + H - 1
h = math.sqrt(2) / 2 ** 15
tesc = np.full((H, W), np.inf, np.float32)               # escape time; inf = no escape seen
e = np.isin(code, (1, 2, 5)); tesc[e] = t[e]
nfree = 0
for p in glob.glob(os.path.join(F, "tile-*-free.txt")):
    rows = [l.split() for l in open(p) if l[0] != "#" and l.strip()]
    if not rows: continue
    L_ = np.array([int(r[0]) for r in rows]); s = 2 ** (15 - L_)
    i = np.array([int(r[2]) for r in rows]) * s - b0; j = np.array([int(r[1]) for r in rows]) * s - a0
    esc = np.array([r[3] == "escaped" for r in rows]); tt = np.array([float(r[5]) for r in rows]); nfree += len(rows)
    ok = esc & np.isin(code[i, j], (3, 6)); tesc[i[ok], j[ok]] = tt[ok]
cls = np.zeros((H, W), np.uint8)                           # 0 outside, 1 escape seen, 2 bound at 2e4 (free run), 3 stable, 4 interior
cls[np.isfinite(tesc)] = 1; cls[np.isin(code, (3, 6)) & ~np.isfinite(tesc)] = 2; cls[code == 7] = 3; cls[code == 9] = 4
tot = int((cls > 0).sum())
lines = [f"2-3-4-sweep-15: {tot} starts in the window, {nfree} free runs read; escape seen {int((cls == 1).sum())}"]
TS = [1000, 2000, 4000, 5000, 10000, 20000]
for T in TS:
    nb = int(((cls == 1) & (tesc > T)).sum() + (cls == 2).sum() + (cls == 3).sum())
    lines.append(f"  bound at t = {T:6d}: {nb:8d} computed starts ({100 * nb / tot:5.2f}%), + {int((cls == 4).sum())} interior not computed; "
                 f"of them escaped later by 2e4: {int(((cls == 1) & (tesc > T)).sum())}")
q = tesc[cls == 1]
lines.append("  escape time percentiles (escapes seen): " + ", ".join(f"{p}% {np.percentile(q, p):.0f}" for p in (10, 50, 90, 99)))

# colours: log10 escape time from 10 to 2e4 on a ramp from pale cream (early) through rose and purple to deep indigo
# (late); no blue, green or orange (the bodies' colours). Bound at 2e4, stable, interior: all black.
STOPS = [(0.0, (255, 248, 225)), (0.35, (245, 175, 175)), (0.6, (205, 70, 140)), (0.82, (110, 25, 120)), (1.0, (35, 10, 60))]
LO, HI = 1.0, math.log10(20000)
def ramp(x):
    x = np.clip(x, 0, 1); out = np.zeros(x.shape + (3,))
    for (x0, c0), (x1, c1) in zip(STOPS, STOPS[1:]):
        m = (x >= x0) & (x <= x1); f = ((x - x0) / (x1 - x0))[m][:, None]; out[m] = np.array(c0) * (1 - f) + np.array(c1) * f
    return out
rgb = np.zeros((H, W, 3)); rgb[:] = (225, 225, 225)
m = cls == 1; rgb[m] = ramp((np.log10(np.maximum(tesc[m], 10)) - LO) / (HI - LO))
rgb[cls == 2] = (0, 0, 0); rgb[cls == 3] = (0, 0, 0); rgb[cls == 4] = (0, 0, 0); rgb = rgb.astype(np.uint8)

raw = [2, 3, 4]; M3 = [x * 3 / sum(raw) for x in raw]; m1, m2, m3 = M3
mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
def disc(T):                                           # as picture_sweep_anosova.py: body 2 left, 3 right, 1 over D
    T = np.asarray(T, complex); q = [T, np.full(T.shape, -0.5 + 0j), np.full(T.shape, 0.5 + 0j)]
    Z1 = math.sqrt(mu1) * (q[0] - q[1]); Z2 = math.sqrt(mu2) * (q[2] - (m1 * q[0] + m2 * q[1]) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi
K = 63000; X0, X1, Y1 = 0.0356702681072429, 0.1098, 0.0845860184994458; PX = 0.07700356293284   # box as picture_sweep_anosova.py; P on y = 0
Wd, Hd = int((X1 - X0) * K) + 1, int(Y1 * K) + 1
idx = np.full((Hd, Wd), -1, np.int64); inD_all = np.zeros((Hd, Wd), bool)
for r0 in range(0, Hd, 256):
    r = np.arange(r0, min(r0 + 256, Hd)); x, y = np.meshgrid(X0 + (np.arange(Wd) + .5) / K, Y1 - (r + .5) / K)
    inD = (x + .5) ** 2 + y ** 2 <= 1; u, v = disc(x + 1j * y)
    a = np.rint(u / h).astype(np.int64); b = np.rint(v / h).astype(np.int64)
    ok = inD & (a >= a0) & (a <= a1) & (b >= b0) & (b <= b1)
    idx[r0:r0 + len(r)] = np.where(ok, (b - b0) * W + (a - a0), -1); inD_all[r0:r0 + len(r)] = inD
def inD_image(src):                                    # lattice image (H, W, 3) -> D image
    out = np.full((Hd, Wd, 3), 236, np.uint8); ok = idx >= 0; out[ok] = src.reshape(-1, 3)[idx[ok]]; out[~inD_all] = 255; return out
def font(s):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()
def mark_P(d, x0, y0, k):
    px, py = x0 + (PX - X0) * K * k, y0 + Hd * k
    d.polygon([(px, py - 3), (px - 14, py - 30), (px + 14, py - 30)], fill=(255, 255, 255))
    d.polygon([(px, py - 9), (px - 8, py - 26), (px + 8, py - 26)], fill=(0, 0, 0))

big = inD_image(rgb); Image.fromarray(big).save(os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-times.png"), optimize=True)
S = 1400; k = S / Hd; small = Image.fromarray(big).resize((round(Wd * k), S), Image.LANCZOS)
Mg = 40; LW = 600; im = Image.new("RGB", (small.width + LW + 3 * Mg, S + 2 * Mg), "white"); d = ImageDraw.Draw(im)
im.paste(small, (Mg, Mg)); d.rectangle([Mg, Mg, Mg + small.width, Mg + S], outline=(150, 150, 150), width=2); mark_P(d, Mg, Mg, k)
f, fb = font(24), font(28); X = 2 * Mg + small.width; y = Mg
d.text((X, y), "When each start escaped (masses 2:3:4, in D)", fill=(0, 0, 0), font=fb); y += 50
bar_h = 520; bx = X + 10
for i in range(bar_h):
    c = tuple(int(v) for v in ramp(np.array([1 - i / (bar_h - 1)]))[0]); d.line([bx, y + i, bx + 50, y + i], fill=c)
d.rectangle([bx, y, bx + 50, y + bar_h], outline=(120, 120, 120))
for T in (10, 30, 100, 300, 1000, 3000, 10000, 20000):
    yy = y + (1 - (math.log10(T) - LO) / (HI - LO)) * (bar_h - 1); d.line([bx + 50, yy, bx + 62, yy], fill=(0, 0, 0), width=2)
    d.text((bx + 70, yy - 13), f"t = {T:,}", fill=(0, 0, 0), font=f)
y += bar_h + 40
for col, name in [((0, 0, 0), "never seen to escape: bound at 20,000"), (None, "  (free run), or stable (bound at 10,000,"),
                  (None, "  not run further), or island interior"), (None, "  (not computed; its neighbours were stable)")]:
    if col: d.rectangle([X + 10, y + 4, X + 40, y + 30], fill=col, outline=(120, 120, 120))
    d.text((X + 56, y), name, fill=(0, 0, 0), font=f); y += 38
y += 10
for line in ["escapes past t = 1000 (10,000 for pink starts)", "come from free runs: right per region,", "not per start", "", "triangle: P"]:
    d.text((X + 10, y), line, fill=(60, 60, 60), font=f); y += 32
im.save(os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-times-legend.png"))

# bound at T: six panels
PS = 640; kk = PS / Hd; pw = round(Wd * kk); G = 30
im = Image.new("RGB", (3 * pw + 4 * G, 2 * (PS + 60) + 2 * G), "white"); d = ImageDraw.Draw(im)
for n_, T in enumerate(TS):
    c = np.zeros((H, W, 3)); c[:] = (225, 225, 225)
    c[cls == 1] = (230, 215, 240); c[(cls == 1) & (tesc > T)] = (0, 0, 0); c[cls == 2] = (0, 0, 0); c[cls == 3] = (0, 0, 0); c[cls == 4] = (0, 0, 0)
    pan = Image.fromarray(inD_image(c.astype(np.uint8))).resize((pw, PS), Image.LANCZOS)
    x0 = G + (n_ % 3) * (pw + G); y0 = G + (n_ // 3) * (PS + 60)
    im.paste(pan, (x0, y0 + 50)); d.rectangle([x0, y0 + 50, x0 + pw, y0 + 50 + PS], outline=(150, 150, 150)); mark_P(d, x0, y0 + 50, kk)
    nb = int(((cls == 1) & (tesc > T)).sum() + (cls == 2).sum() + (cls == 3).sum())
    d.text((x0, y0 + 8), f"bound at t = {T:,}: {100 * nb / tot:.2f}% (+ interior)", fill=(0, 0, 0), font=font(26))
im.save(os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-bound.png"))
print("\n".join(lines)); open(os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-times.txt"), "w").write("\n".join(lines) + "\n")
