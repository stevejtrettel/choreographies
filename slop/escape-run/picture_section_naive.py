# The plainest Poincare-section picture (Steve 2026-12-07): every section point of an orbit (section_points.jl), drawn
# as where the light body is at that crossing, x' across, y' up (the shape coordinate z: the other two bodies at
# -1/2 and +1/2). No slicing, no colour code. One panel per orbit, each scaled to its own points.
#   python slop/escape-run/picture_section_naive.py <out png> <section file> <title> [...]
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
P_ = 800; M = 70
def font(s):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()
out = sys.argv[1]; items = list(zip(sys.argv[2::2], sys.argv[3::2]))
im = Image.new("RGB", (len(items) * (P_ + M) + M, P_ + 3 * M), "white"); d = ImageDraw.Draw(im)
for c, (f, title) in enumerate(items):
    P = np.loadtxt(f); a, b = P[:, 0], P[:, 1]; x0 = M + c * (P_ + M); y0 = 1.3 * M
    s = 0.92 * P_ / max(np.ptp(a), np.ptp(b)); ca, cb = (a.min() + a.max()) / 2, (b.min() + b.max()) / 2
    d.rectangle([x0, y0, x0 + P_, y0 + P_], outline=(150, 150, 150), width=2)
    for i in range(len(a)):
        px = x0 + P_ / 2 + (a[i] - ca) * s; py = y0 + P_ / 2 - (b[i] - cb) * s; d.ellipse([px - 1.6, py - 1.6, px + 1.6, py + 1.6], fill=(60, 20, 110))
    d.text((x0, y0 - 14), f"{title} ({len(P) - 1:,} crossings)", fill=(16, 19, 26), font=font(28), anchor="ls")
    d.text((x0, y0 + P_ + 12), f"x' across, y' up; panel width {P_ / s:.3g}", fill=(90, 90, 90), font=font(20), anchor="lt")
im.save(out); print(out, im.size)
