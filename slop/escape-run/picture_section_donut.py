# The section points (section_points.jl) unfolded into a doughnut (Steve 2026-12-07: a view where the torus looks like
# a torus). A section point has two wobbles: transverse (y', y'') and in-line (x', x''). Each pair, centred and scaled
# by its spread, is a point circling its centre. The transverse angle is taken as the long way round the doughnut,
# the in-line pair as the cross-section: 3D point ((R + p) cos th, (R + p) sin th, q), (p, q) the in-line pair scaled
# to the tube's radius. A torus orbit lies on a surface (each cross-section a closed curve); a chaotic one does not.
# Drawn in perspective from above at an angle, dots darker nearer the eye, two views per orbit.
# PROJECT=1 (environment): instead, the plain projection onto three of the four coordinates, (x', x'', y'), each
# centred and scaled by its spread (y'' dropped).
#   python slop/escape-run/picture_section_donut.py <out png> <section file> <title> [...]
import os
import sys, math, numpy as np
from PIL import Image, ImageDraw, ImageFont
P_ = 700; M = 60; R = 1.0; TUBE = 0.42
def font(s):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()
def donut(P):
    z = lambda c: (c - c.mean()) / c.std()
    if os.environ.get("PROJECT") == "1":
        X = np.stack([z(P[:, 0]), z(P[:, 2]), z(P[:, 1])], 1); return X * (R + TUBE) / np.percentile(np.abs(X), 99.5)
    th = np.arctan2(z(P[:, 3]), z(P[:, 1])); p, q = z(P[:, 0]), z(P[:, 2])
    k = TUBE / np.percentile(np.hypot(p, q), 99); p, q = p * k, q * k
    return np.stack([(R + p) * np.cos(th), (R + p) * np.sin(th), q], 1)
def view(d, x0, y0, X, tilt):
    c, s = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
    Y = X[:, 1] * c - X[:, 2] * s; Z = X[:, 1] * s + X[:, 2] * c        # tilt about the x axis; Z toward the eye
    o = np.argsort(Z); sc = 0.45 * P_ / (R + TUBE + 0.1)
    zn = (Z - Z.min()) / max(1e-12, np.ptp(Z))
    d.rectangle([x0, y0, x0 + P_, y0 + P_], outline=(170, 170, 170), width=2)
    for i in o:
        g = zn[i]; col = tuple(int(v) for v in (np.array([205, 195, 235]) * (1 - g) + np.array([45, 15, 95]) * g))
        px = x0 + P_ / 2 + X[i, 0] * sc; py = y0 + P_ / 2 - Y[i] * sc; d.ellipse([px - 1.7, py - 1.7, px + 1.7, py + 1.7], fill=col)
out = sys.argv[1]; items = list(zip(sys.argv[2::2], sys.argv[3::2]))
im = Image.new("RGB", (2 * P_ + 3 * M, len(items) * (P_ + 2 * M) + M // 2), "white"); d = ImageDraw.Draw(im)
for r, (f, title) in enumerate(items):
    X = donut(np.loadtxt(f)); y0 = M + r * (P_ + 2 * M)
    d.text((M, y0 - 12), f"{title}: {len(X) - 1:,} crossings", fill=(16, 19, 26), font=font(28), anchor="ls")
    view(d, M, y0, X, 55); view(d, 2 * M + P_, y0, X, 80)
    d.text((M, y0 + P_ + 10), "seen from above at an angle", fill=(90, 90, 90), font=font(20), anchor="lt")
    d.text((2 * M + P_, y0 + P_ + 10), "nearly edge on", fill=(90, 90, 90), font=font(20), anchor="lt")
im.save(out); print(out, im.size)
