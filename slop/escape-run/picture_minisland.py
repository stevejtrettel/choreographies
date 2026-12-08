# The mini-island zoom's fates picture (Steve 2026-12-07), in D, upright, the Newton brake orbit's start marked; the same
# classes and colours as the island-fates picture (picture_sweep_free_anosova.py): escaped in the main run or the 1e4
# rerun, the paper's body colour (lightest #2a78d6, middle #1baf7a, heaviest #eb6834); chaotic then escaped in the free
# run, that body's colour very pale; chaotic and still bound at 2e4, magenta; stable (bound at 1e4, never chaotic), black.
# Reads runs/masses-2-3-4/minisland/<name>{,-t1e4,-free}.txt (minisland.sh). Each pixel of D shows its lattice point.
#   python slop/escape-run/picture_minisland.py <name> <r> <level> [pixels across, default 1000]
# -> pictures/minisland-<name>.png (with legend) and .txt (counts)
import os, sys, math, numpy as np
from PIL import Image, ImageDraw, ImageFont
name, r, L = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); NPX = int(sys.argv[4]) if len(sys.argv) > 4 else 1000
X, Y = 0.0912107151512, 0.0180702150350
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
D = os.path.join(root, "runs", "masses-2-3-4", "minisland")
h = math.sqrt(2) / 2 ** L
def read(p):
    out = {}
    if not os.path.exists(p): return out
    for l in open(p):
        if l[0] == "#": continue
        c = l.split(); s = 2 ** (L - int(c[0])); out[(int(c[1]) * s, int(c[2]) * s)] = (c[3], int(c[4]), float(c[5]))
    return out
main, rer, free = read(os.path.join(D, f"{name}.txt")), read(os.path.join(D, f"{name}-t1e4.txt")), read(os.path.join(D, f"{name}-free.txt"))
RANK = [(0x2a, 0x78, 0xd6), (0x1b, 0xaf, 0x7a), (0xeb, 0x68, 0x34)]   # body 1, 2, 3 = mass 2, 3, 4 = lightest, middle, heaviest
PALE = 0.22; pale = lambda c: tuple(int(255 - PALE * (255 - x)) for x in c)
MAG, BLK, OUT, NODATA = (200, 0, 160), (0, 0, 0), (255, 255, 255), (225, 225, 225)
cls = {}; col = {}
for k, (o, b, t) in main.items():
    if o == "undecided" and k in rer: o, b, t = rer[k]
    if o == "escaped": cls[k] = 1; col[k] = RANK[b - 1]
    elif o == "uncertain":
        f = free.get(k)
        if f is None: cls[k] = 0; col[k] = NODATA
        elif f[0] == "escaped": cls[k] = 2; col[k] = pale(RANK[f[1] - 1])
        else: cls[k] = 3; col[k] = MAG
    elif o == "undecided": cls[k] = 4 if k in rer else 0; col[k] = BLK if k in rer else NODATA
    else: cls[k] = 0; col[k] = NODATA
n = np.bincount(np.array(list(cls.values()), int), minlength=5); tot = n.sum()
NAMES = ["not finished", "escaped (main run or 1e4 rerun)", "chaotic, then escaped in the free run", "chaotic, still bound at 20,000", "stable: bound at 10,000, never chaotic"]
lines = [f"minisland {name}: D square ({X}, {Y}) +- {r}, level {L}, {tot} starts"] + [f"  {NAMES[c]:40s} {n[c]:8d} {100 * n[c] / max(tot, 1):6.2f}%" for c in range(5)]
print("\n".join(lines)); open(os.path.join(root, "pictures", f"minisland-{name}.txt"), "w").write("\n".join(lines) + "\n")

raw = [2, 3, 4]; M3 = [x * 3 / sum(raw) for x in raw]; m1, m2, m3 = M3
mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
def disc(T):                                           # as picture_sweep_anosova.py
    T = np.asarray(T, complex); q = [T, np.full(T.shape, -0.5 + 0j), np.full(T.shape, 0.5 + 0j)]
    Z1 = math.sqrt(mu1) * (q[0] - q[1]); Z2 = math.sqrt(mu2) * (q[2] - (m1 * q[0] + m2 * q[1]) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi
K = NPX / (2 * r); img = np.full((NPX, NPX, 3), 255, np.uint8)
x, y = np.meshgrid(X - r + (np.arange(NPX) + .5) / K, Y + r - (np.arange(NPX) + .5) / K)
U, V = disc(x + 1j * y); A = np.rint(U / h).astype(np.int64); B = np.rint(V / h).astype(np.int64)
for i in range(NPX):
    for j in range(NPX):
        img[i, j] = col.get((A[i, j], B[i, j]), OUT)

def font(s):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()
Mg = 40; LW = 640; im = Image.new("RGB", (NPX + LW + 3 * Mg, max(NPX, 760) + 2 * Mg), "white"); d = ImageDraw.Draw(im)
im.paste(Image.fromarray(img), (Mg, Mg)); d.rectangle([Mg, Mg, Mg + NPX, Mg + NPX], outline=(150, 150, 150), width=2)
c = Mg + NPX / 2
d.ellipse([c - 16, c - 16, c + 16, c + 16], outline=(255, 255, 255), width=4); d.ellipse([c - 12, c - 12, c + 12, c + 12], outline=(0, 0, 0), width=4)
f, fb = font(24), font(28); Xl = 2 * Mg + NPX; yy = Mg
d.text((Xl, yy), "Masses 2:3:4, in D", fill=(0, 0, 0), font=fb); yy += 44
spacing = h / math.sqrt(abs(np.linalg.det(np.array([[2.27547292, 0.70091238], [1.3531089, -1.17623678]]))))
for t in [f"x {X - r:.5f} .. {X + r:.5f}", f"y {Y - r:.5f} .. {Y + r:.5f}", f"level {L}: spacing about {spacing:.1e} in D",
          "ring: the Newton brake orbit's start", f"  ({X}, {Y})", ""]:
    d.text((Xl, yy), t, fill=(0, 0, 0), font=f); yy += 34
LEG = [([RANK[0], RANK[1], RANK[2]], NAMES[1], n[1]), ([pale(cc) for cc in RANK], NAMES[2], n[2]), ([MAG], NAMES[3], n[3]), ([BLK], NAMES[4], n[4])]
for cols, nm, cnt in LEG:
    for i, cc in enumerate(cols): d.rectangle([Xl + 30 * i, yy + 4, Xl + 30 * i + 24, yy + 28], fill=tuple(cc), outline=(120, 120, 120))
    d.text((Xl + 100, yy), nm, fill=(0, 0, 0), font=f); d.text((Xl + 100, yy + 30), f"{cnt:,} starts, {100 * cnt / max(tot, 1):.2f}%", fill=(90, 90, 90), font=f); yy += 72
d.text((Xl, yy + 10), "lightest (2) blue, middle (3) green, heaviest (4) orange", fill=(0, 0, 0), font=f)
p = os.path.join(root, "pictures", f"minisland-{name}.png"); im.save(p); print(p, im.size)
