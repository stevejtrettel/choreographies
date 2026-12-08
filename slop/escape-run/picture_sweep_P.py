# The island-A sweep's reason map with the point P marked, a zoom around P, and a legend (for the Mac agent's
# stable-story write-up, Steve 2026-12-07). Reads reasons/2-3-4-sweep-15.npz (reason_map.py: row = b - b0, column =
# a - a0) and draws with palette.REASON; P's ring is red-orange-free: a black-and-white ring.
#   python slop/escape-run/picture_sweep_P.py [zoom half-width in starts, default 120]
# -> output/escape-engine/pictures/2-3-4-sweep-15-reasons-P.png
import os, sys, math, numpy as np
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(here, "..", "escape-engine-experiments"))
from palette import REASON
root = os.path.join(here, "..", "..", "output", "escape-engine")
z = np.load(os.path.join(root, "reasons", "2-3-4-sweep-15.npz")); code = z["code"]; a0, b0 = int(z["a0"]), int(z["b0"])
H, W = code.shape; h = math.sqrt(2) / 2 ** 15
Pu, Pv = -0.755058221759, 1.195778859888; Pa, Pb = Pu / h, Pv / h           # P in level-15 lattice units
img = REASON[code][::-1]                                                       # top row = largest b
col = Pa - a0; row = (H - 1) - (Pb - b0)
R = int(sys.argv[1]) if len(sys.argv) > 1 else 120

def font(s):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()
def ring(d, x, y, r, w):
    d.ellipse([x - r - w, y - r - w, x + r + w, y + r + w], outline=(255, 255, 255), width=w)
    d.ellipse([x - r, y - r, x + r, y + r], outline=(0, 0, 0), width=w)

S = 1000                                                                       # panel size
full = Image.fromarray(img.astype(np.uint8)); k = S / max(W, H)
full = full.resize((round(W * k), round(H * k)), Image.LANCZOS)
c0, r0 = int(round(col)) - R, int(round(row)) - R
zoom = Image.fromarray(img[max(r0, 0):r0 + 2 * R + 1, max(c0, 0):c0 + 2 * R + 1].astype(np.uint8))
zk = S / zoom.width; zoom = zoom.resize((S, round(zoom.height * zk)), Image.NEAREST)

M = 40; LW = 520
im = Image.new("RGB", (2 * S + LW + 4 * M, S + 2 * M), "white"); d = ImageDraw.Draw(im)
im.paste(full, (M, M)); d.rectangle([M, M, M + full.width, M + full.height], outline=(150, 150, 150), width=2)
px, py = M + (col + 0.5) * k, M + (row + 0.5) * k
zx0, zy0 = M + (c0) * k, M + (r0) * k; zx1, zy1 = M + (c0 + 2 * R + 1) * k, M + (r0 + 2 * R + 1) * k
d.rectangle([zx0, zy0, zx1, zy1], outline=(0, 0, 0), width=3); ring(d, px, py, 14, 4)
X = 2 * M + S; im.paste(zoom, (X, M)); d.rectangle([X, M, X + S, M + zoom.height], outline=(150, 150, 150), width=2)
ring(d, X + (col - c0 + 0.5) * zk, M + (row - r0 + 0.5) * zk, 16, 4)

f, fb = font(22), font(26); x = 3 * M + 2 * S; y = M
d.text((x, y), "Masses 2:3:4, level 15", fill=(0, 0, 0), font=fb); y += 40
for line in [f"Left: the whole sweep, a {a0}..{a0 + W - 1}, b {b0}..{b0 + H - 1}",
             f"Right: {2 * R + 1} x {2 * R + 1} starts around P", "u to the right, v up", "",
             f"P = ({Pu:.6f}, {Pv:.6f}), |P| = sqrt 2 (rim)", f"   a = {Pa:.1f}, b = {Pb:.1f}", ""]:
    d.text((x, y), line, fill=(0, 0, 0), font=f); y += 30
LEG = [(1, "escaped, full colour"), (2, "escaped, faded"), (3, "chaotic: stretch limit 1e10"),
       (5, "bound at 1000, escaped by 1e4"), (6, "bound at 1000, chaotic by 1e4"), (7, "stable: bound at 1e4"),
       (9, "island interior, not computed"), (0, "outside the disc")]
for c, name in LEG:
    d.rectangle([x, y + 3, x + 26, y + 27], fill=tuple(int(v) for v in REASON[c]), outline=(120, 120, 120))
    d.text((x + 38, y), name, fill=(0, 0, 0), font=f); y += 36
counts = {c: int((code == c).sum()) for c, _ in LEG}
print("P pixel", col, row, "; neighbourhood codes:\n", code[int(round(Pb - b0)) - 3:int(round(Pb - b0)) + 4, int(round(col)) - 3:int(round(col)) + 4][::-1])
out = os.path.join(root, "pictures", "2-3-4-sweep-15-reasons-P.png"); im.save(out); print(out, im.size, counts)
