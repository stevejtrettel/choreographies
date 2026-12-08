# The island-A sweep (2:3:4, level 15) with the chaotic starts split by their free run to 2e4, in the Agekyan-Anosova
# domain D, upright (y up), the point P marked (asked by the Mac agent through Steve, 2026-12-07). Classes, per start:
#   escaped      escaped in the main run (to 1000) or the 1e4 rerun, with derivatives: the body's colour by mass rank
#                (the paper's colours, Steve 2026-12-07: lightest #2a78d6 blue, middle #1baf7a green, heaviest #eb6834
#                orange), unfaded; island interior black like the stable starts (Steve: "just black")
#   chaotic, then escaped in the free run: the escaping body's colour, very pale (an untrusted body)
#   chaotic, still bound at 2e4: magenta
#   stable (bound at 1e4, never chaotic): black;   island interior, not computed: dark grey;   outside: light grey
# Counts are of lattice starts; the start map is equal-area (Lambert), so they are also area fractions of the shape
# sphere. Reads reasons/2-3-4-sweep-15.npz; D and its map to the disc as picture_sweep_anosova.py.
#   python slop/escape-run/picture_sweep_free_anosova.py [K, default 63000]
# -> pictures/2-3-4-sweep-15-anosova-free.png (full size, no legend), -free-legend.png (smaller, legend, P), -free.txt
import os, sys, math, numpy as np
from PIL import Image, ImageDraw, ImageFont
Image.MAX_IMAGE_PIXELS = None
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(here, "..", "escape-engine-experiments"))
RANK = [(0x2a, 0x78, 0xd6), (0x1b, 0xaf, 0x7a), (0xeb, 0x68, 0x34)]     # lightest, middle, heaviest (the paper)
root = os.path.join(here, "..", "..", "output", "escape-engine")
z = np.load(os.path.join(root, "reasons", "2-3-4-sweep-15.npz")); code, body, bf = z["code"], z["body"], z["body_free"]
a0, b0 = int(z["a0"]), int(z["b0"]); H, W = code.shape; a1, b1 = a0 + W - 1, b0 + H - 1
L = 15; h = math.sqrt(2) / 2 ** L
# body k (1, 2, 3) has mass 2, 3, 4: lightest, middle, heaviest
BODYC = np.array([(0, 0, 0)] + RANK, float)
PALE = 0.22                                            # share of the body colour left in "very pale"
cls = np.zeros((H, W), np.uint8)                       # 0 outside, 1 escaped, 2 chaotic then escaped, 3 chaotic bound, 4 stable, 5 interior
cls[np.isin(code, (1, 2, 5))] = 1
ch = np.isin(code, (3, 6)); cls[ch & (bf > 0)] = 2; cls[ch & (bf == 0)] = 3
cls[code == 7] = 4; cls[code == 9] = 5
assert not np.isin(code, (4, 8)).any()
rgb = np.zeros((H, W, 3), float); rgb[:] = (225, 225, 225)
e = cls == 1; rgb[e] = BODYC[body[e]]
p = cls == 2; rgb[p] = 255 - PALE * (255 - BODYC[bf[p]])
rgb[cls == 3] = (200, 0, 160); rgb[cls == 4] = (0, 0, 0); rgb[cls == 5] = (0, 0, 0)
rgb = rgb.astype(np.uint8)
NAMES = ["outside the disc", "escaped (main run or 1e4 rerun)", "chaotic, then escaped in the free run",
         "chaotic, still bound at 20,000", "stable: bound at 10,000, never chaotic", "island interior, not computed"]
n = np.bincount(cls.ravel(), minlength=6); tot = n[1:].sum()
lines = [f"2-3-4-sweep-15, level 15, window a {a0}..{a1}, b {b0}..{b1}; {tot} starts in the disc (area fractions = counts)"]
lines += [f"  {NAMES[c]:42s} {n[c]:9d}  {100 * n[c] / tot:6.2f}%" for c in range(1, 6)]
sub = [(k, int((e & (body == k)).sum()), int((p & (bf == k)).sum())) for k in (1, 2, 3)]
lines += ["  by body (escaped / chaotic then escaped):"] + [f"    {['', 'lightest (2)', 'middle (3)', 'heaviest (4)'][k]:14s} {x:9d} {y:9d}" for k, x, y in sub]
lines += [f"  chaotic starts in all {n[2] + n[3]}: free run bound at 2e4 {100 * n[3] / (n[2] + n[3]):.2f}%"]

raw = [2, 3, 4]; M = [x * 3 / sum(raw) for x in raw]; m1, m2, m3 = M
mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
def disc(T):                                           # as picture_sweep_anosova.py: body 2 left, 3 right, 1 over D
    T = np.asarray(T, complex); q = [T, np.full(T.shape, -0.5 + 0j), np.full(T.shape, 0.5 + 0j)]
    Z1 = math.sqrt(mu1) * (q[0] - q[1]); Z2 = math.sqrt(mu2) * (q[2] - (m1 * q[0] + m2 * q[1]) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi
# the same box of D as picture_sweep_anosova.py
K = int(sys.argv[1]) if len(sys.argv) > 1 else 63000
X0, X1, Y0, Y1 = 0.0356702681072429, 0.1098, 0.0, 0.0845860184994458
Wd, Hd = int((X1 - X0) * K) + 1, int((Y1 - Y0) * K) + 1
out = np.empty((Hd, Wd, 3), np.uint8)
for r0 in range(0, Hd, 256):
    r = np.arange(r0, min(r0 + 256, Hd)); x, y = np.meshgrid(X0 + (np.arange(Wd) + .5) / K, Y1 - (r + .5) / K)
    inD = (x + .5) ** 2 + y ** 2 <= 1; u, v = disc(x + 1j * y)
    a = np.rint(u / h).astype(np.int64); b = np.rint(v / h).astype(np.int64)
    ok = inD & (a >= a0) & (a <= a1) & (b >= b0) & (b <= b1)
    blk = np.where(ok[..., None], rgb[np.clip(b - b0, 0, H - 1), np.clip(a - a0, 0, W - 1)], np.uint8(236)); blk[~inD] = 255
    out[r0:r0 + len(r)] = blk
# P in D: on the collinear edge y = 0; Newton on x
Pu, Pv = -0.755058221759, 1.195778859888
xs = np.linspace(0, 0.5, 200001); U, V = disc(xs + 0j); x = xs[np.argmin((U - Pu) ** 2 + (V - Pv) ** 2)]
for _ in range(50):
    U, V = disc([x]); g = 1e-9; U2, V2 = disc([x + g]); du, dv = (U2 - U)[0] / g, (V2 - V)[0] / g
    x -= ((U[0] - Pu) * du + (V[0] - Pv) * dv) / (du * du + dv * dv)
U, V = disc([x]); errP = math.hypot(U[0] - Pu, V[0] - Pv)
lines.append(f"P = (u, v) ({Pu}, {Pv}) -> D ({x:.8f}, 0), map error {errP:.1e}")
print("\n".join(lines)); open(os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-free.txt"), "w").write("\n".join(lines) + "\n")
Image.fromarray(out).save(os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-free.png"), optimize=True)

def font(s):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()
S = 1400; k = S / Hd; small = Image.fromarray(out).resize((round(Wd * k), S), Image.LANCZOS)
Mg = 40; LW = 640; im = Image.new("RGB", (small.width + LW + 3 * Mg, S + 2 * Mg), "white"); d = ImageDraw.Draw(im)
im.paste(small, (Mg, Mg)); d.rectangle([Mg, Mg, Mg + small.width, Mg + S], outline=(150, 150, 150), width=2)
px, py = Mg + (x - X0) * K * k, Mg + S
d.polygon([(px, py - 4), (px - 16, py - 34), (px + 16, py - 34)], fill=(255, 255, 255))
d.polygon([(px, py - 10), (px - 10, py - 30), (px + 10, py - 30)], fill=(0, 0, 0))
f, fb = font(24), font(28); X = 2 * Mg + small.width; y = Mg
d.text((X, y), "Masses 2:3:4, level 15, in D", fill=(0, 0, 0), font=fb); y += 44
for t in [f"x {X0:.4f}..{X1:.4f} to the right, y {Y0:.0f}..{Y1:.4f} up", "mass 3 at (-1/2, 0), mass 4 at (1/2, 0), mass 2 at (x, y)",
          f"P (triangle): ({x:.5f}, 0), collinear", ""]:
    d.text((X, y), t, fill=(0, 0, 0), font=f); y += 34
LEG = [([RANK[0], RANK[1], RANK[2]], NAMES[1], n[1]), ([tuple(int(255 - PALE * (255 - c)) for c in RANK[i]) for i in range(3)], NAMES[2], n[2]),
       ([(200, 0, 160)], NAMES[3], n[3]), ([(0, 0, 0)], "stable, or island interior (not computed)", n[4] + n[5])]
for cols, name, c in LEG:
    for i, col in enumerate(cols): d.rectangle([X + 30 * i, y + 4, X + 30 * i + 24, y + 28], fill=tuple(col), outline=(120, 120, 120))
    d.text((X + 100, y), name, fill=(0, 0, 0), font=f); d.text((X + 100, y + 30), f"{c:,} starts, {100 * c / tot:.2f}%", fill=(90, 90, 90), font=f); y += 72
d.text((X, y + 10), "body colours: lightest (2) blue, middle (3)", fill=(0, 0, 0), font=f)
d.text((X, y + 44), "green, heaviest (4) orange", fill=(0, 0, 0), font=f)
p = os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-free-legend.png"); im.save(p); print(p, im.size)
