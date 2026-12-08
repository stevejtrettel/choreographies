# Section points of example orbits (section_points.jl), in the two planes the frequencies are measured in
# (frequencies.jl): (x' - X0, x'') gives nuIn, (y', y'') gives nuTr. One row per orbit; points coloured by crossing
# number (early light, late dark purple), so a torus shows the same thin closed band throughout and a chaotic orbit
# wanders. Each panel scaled to its own points (the scale is printed under it).
#   python slop/escape-run/picture_section_points.py <out png> <section file> <title> [<section file> <title> ...]
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
X0 = 0.07700356293284; P_ = 760; M = 70
def font(s):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()
out = sys.argv[1]; items = list(zip(sys.argv[2::2], sys.argv[3::2]))
W, H = 2 * P_ + 3 * M, len(items) * (P_ + 2 * M) + M
im = Image.new("RGB", (W, H), "white"); d = ImageDraw.Draw(im)
for r, (f, title) in enumerate(items):
    P = np.loadtxt(f); n = len(P)
    y0 = M + r * (P_ + 2 * M); d.text((M, y0 - 10), title, fill=(16, 19, 26), font=font(30), anchor="ls")
    for c, (a, b, lab) in enumerate(((P[:, 0] - X0, P[:, 2], "in-line plane: x' - X0 across, x'' up  (gives nuIn)"),
                                     (P[:, 1], P[:, 3], "transverse plane: y' across, y'' up  (gives nuTr)"))):
        x0 = M + c * (P_ + M); s = 0.92 * P_ / max(np.ptp(a), np.ptp(b)); ca, cb = (a.min() + a.max()) / 2, (b.min() + b.max()) / 2
        d.rectangle([x0, y0, x0 + P_, y0 + P_], outline=(150, 150, 150), width=2)
        for i in range(n):
            px = x0 + P_ / 2 + (a[i] - ca) * s; py = y0 + P_ / 2 - (b[i] - cb) * s; g = i / (n - 1)
            col = tuple(int(v) for v in (np.array([200, 185, 235]) * (1 - g) + np.array([60, 20, 110]) * g))
            d.ellipse([px - 2.2, py - 2.2, px + 2.2, py + 2.2], fill=col)
        d.text((x0, y0 + P_ + 12), lab, fill=(60, 60, 60), font=font(20), anchor="lt")
        d.text((x0, y0 + P_ + 40), f"panel width {P_ / s:.3g}", fill=(110, 110, 110), font=font(18), anchor="lt")
im.save(out); print(out, im.size)
