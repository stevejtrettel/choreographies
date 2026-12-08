# A torus made visible in the 4-dimensional section (section_points.jl points (x', y', x'', y'')): keep only the
# crossings whose transverse motion is at one phase (angle of (y', y'') about its mean, each scaled by its spread,
# within +-DELTA of 0: y' at its largest), and draw those in the in-line plane (x' - X0, x''). On a 2-torus that is a
# closed curve; a chaotic orbit scatters. Left: the transverse plane with the kept points dark; right: the slice.
#   python slop/escape-run/picture_section_slice.py <out png> <section file> <title> [...]
import sys, math, numpy as np
from PIL import Image, ImageDraw, ImageFont
X0 = 0.07700356293284; DELTA = 0.02 * math.pi; P_ = 760; M = 70
def font(s):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()
def panel(d, x0, y0, a, b, k, n, light=None):
    A, B = (light if light is not None else (a, b))          # the scale from all points shown
    s = 0.92 * P_ / max(np.ptp(A), np.ptp(B)); ca, cb = (A.min() + A.max()) / 2, (B.min() + B.max()) / 2
    d.rectangle([x0, y0, x0 + P_, y0 + P_], outline=(150, 150, 150), width=2)
    if light is not None:
        for i in range(len(light[0])):
            px = x0 + P_ / 2 + (light[0][i] - ca) * s; py = y0 + P_ / 2 - (light[1][i] - cb) * s; d.point((px, py), fill=(215, 205, 240))
    for i in range(len(a)):
        g = k[i] / max(1, n - 1); col = tuple(int(v) for v in (np.array([190, 170, 235]) * (1 - g) + np.array([60, 20, 110]) * g))
        px = x0 + P_ / 2 + (a[i] - ca) * s; py = y0 + P_ / 2 - (b[i] - cb) * s; d.ellipse([px - 2.5, py - 2.5, px + 2.5, py + 2.5], fill=col)
    return P_ / s
out = sys.argv[1]; items = list(zip(sys.argv[2::2], sys.argv[3::2]))
im = Image.new("RGB", (2 * P_ + 3 * M, len(items) * (P_ + 2 * M) + M), "white"); d = ImageDraw.Draw(im)
for r, (f, title) in enumerate(items):
    P = np.loadtxt(f); n = len(P); k = np.arange(n)
    yp, ypp = P[:, 1], P[:, 3]; th = np.arctan2((ypp - ypp.mean()) / ypp.std(), (yp - yp.mean()) / yp.std())
    keep = np.abs(th) < DELTA
    y0 = M + r * (P_ + 2 * M); d.text((M, y0 - 10), f"{title}: {n - 1:,} crossings, {keep.sum():,} in the slice", fill=(16, 19, 26), font=font(30), anchor="ls")
    w1 = panel(d, M, y0, yp[keep], ypp[keep], k[keep], n, light=(yp, ypp))
    w2 = panel(d, 2 * M + P_, y0, P[keep, 0] - X0, P[keep, 2], k[keep], n)
    d.text((M, y0 + P_ + 12), "transverse plane y', y'': all points light, the slice dark", fill=(60, 60, 60), font=font(20), anchor="lt")
    d.text((2 * M + P_, y0 + P_ + 12), "the slice in the in-line plane x' - X0, x''", fill=(60, 60, 60), font=font(20), anchor="lt")
    d.text((M, y0 + P_ + 40), f"panel width {w1:.3g}", fill=(110, 110, 110), font=font(18), anchor="lt")
    d.text((2 * M + P_, y0 + P_ + 40), f"panel width {w2:.3g}; colour: crossing number, early light, late dark", fill=(110, 110, 110), font=font(18), anchor="lt")
im.save(out); print(out, im.size)
