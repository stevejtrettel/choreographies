# The equal-mass escape map drawn from the exported zips alone (equal-wedge14f-<k>-of-5.zip, made by
# export_picture_data.sh). Stands alone: needs only Python 3 with numpy and pillow, not the rest of the repository.
#   python draw_from_export.py <folder holding the five zips> [white | black] [K, default 6000] [output folder]
#   -> wedge-<ground>.png      the wedge, one pixel per level-14 lattice point (16384 x 14200)
#      anosova-<ground>.png    the same on the Agekyan-Anosova domain D (K/2 + 1 wide, K * sqrt(3)/2 + 1 high)
# It repeats picture_adaptive.py (stretch mode) and picture_anosova.py (with `half`) step for step.
# Colour = the escaping body (1 blue, 2 red-orange, 3 green). Brightness from P = grid spacing x sideways stretch:
# full colour for P <= 0.1, fading evenly in log P to 32% at P >= 2; cells the subdivision finished: full colour.
# white: not decided is white and colours fade toward white. black: not decided is #141414 and colours fade to black.
# Memory: about 3 GB. Time: a few minutes, most of it reading 17.4 million lines.
import sys, os, io, math, glob, zipfile
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

src = sys.argv[1]; ground = sys.argv[2] if len(sys.argv) > 2 else "white"
K = int(sys.argv[3]) if len(sys.argv) > 3 else 6000; outdir = sys.argv[4] if len(sys.argv) > 4 else src
assert ground in ("white", "black")
BASE, TARGET = 11, 14
COL = np.array([(0x14, 0x14, 0x14), (0x2a, 0x78, 0xd6), (0xeb, 0x68, 0x34), (0x1b, 0xaf, 0x7a)], dtype=np.uint8)
P_FULL, P_DARK, DARK = 0.1, 2.0, 0.32
def stretch_brightness(P):
    t = np.clip((np.log10(np.maximum(P, 1e-30)) - np.log10(P_FULL)) / (np.log10(P_DARK) - np.log10(P_FULL)), 0.0, 1.0)
    return (1.0 - (1.0 - DARK) * t).astype(np.float32)

# every text file of the five zips, by name
members = {}
zips = sorted(glob.glob(os.path.join(src, "equal-wedge14f-*-of-5.zip")))
assert len(zips) == 5, f"expected five zips named equal-wedge14f-<k>-of-5.zip in {src}, found {len(zips)}"
for zp in zips:
    z = zipfile.ZipFile(zp)
    for n in z.namelist(): members[os.path.basename(n)] = (z, n)
def lines(name):
    z, n = members[name]
    return io.TextIOWrapper(z.open(n), encoding="utf8")
order = ["levels-up-to-11.txt", "level-12.txt", "level-13.txt"] + [f"level-14-part-{k}-of-3.txt" for k in (1, 2, 3)]
for n in order + [f"finished-{l}.txt" for l in range(BASE, TARGET + 1)]: assert n in members, f"{n} is not in the zips"

W = 2 ** TARGET; H = (int(math.ceil(2 ** BASE * math.sqrt(3) / 2)) + 1) * 2 ** (TARGET - BASE)
full = np.full((H, W), -1, dtype=np.int8)          # -1 outside the wedge, 0 not decided, 1-3 the escaping body
bs = np.ones((H, W), dtype=np.float32)             # brightness
total = 0; counts = {}
for name in order:                                  # coarse to fine, so a finer point overwrites the block under it
    L, A, B, C, S = [], [], [], [], []
    for line in lines(name):
        if line[0] == "#": continue
        c = line.split()
        L.append(int(c[0])); A.append(int(c[1])); B.append(-int(c[2])); C.append(int(c[4]) if c[3] == "escaped" else 0)
        S.append(float("inf") if c[5] in ("NaN", "nan") else float(c[5])); counts[c[3]] = counts.get(c[3], 0) + 1
    L = np.array(L); A = np.array(A); B = np.array(B); C = np.array(C, dtype=np.int8); S = np.array(S)
    total += len(L)
    b = stretch_brightness(math.sqrt(2) / 2.0 ** L * S)
    pos = 2 ** (TARGET - L)                         # where the point sits at the target level
    for lev in np.unique(np.maximum(L, BASE)):      # block size: points up to the base level fill a base cell
        m = np.maximum(L, BASE) == lev; s = 2 ** (TARGET - int(lev))
        x0 = (A * pos)[m]; y0 = (B * pos)[m]; cm = C[m]; bm = b[m]
        for dy in range(s):
            for dx in range(s):
                yy = y0 + dy; xx = x0 + dx; ok = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W)
                full[yy[ok], xx[ok]] = cm[ok]; bs[yy[ok], xx[ok]] = bm[ok]
    print(f"{name}: {len(L)} starts", flush=True)
print(f"{total} starts in all (expected 17382331): " + ", ".join(f"{k} {v}" for k, v in sorted(counts.items())))
assert total == 17382331, "the zips are incomplete"

for level in range(BASE, TARGET + 1):               # cells the rule finished with a colour: full brightness
    d = np.loadtxt(lines(f"finished-{level}.txt"), dtype=np.int64, ndmin=2); s = 2 ** (TARGET - level)
    x0 = d[:, 0] * s; y0 = -(d[:, 1] + 1) * s
    for dy in range(s):
        for dx in range(s):
            yy = y0 + dy; xx = x0 + dx; ok = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W)
            bs[yy[ok], xx[ok]] = 1.0

inside = full >= 0
if ground == "white": bs[full == 0] = 0.0
img = np.full((H, W, 3), 255, dtype=np.uint8)
for r in range(0, H, 1024):                         # in bands of rows, to keep memory down
    f = full[r:r + 1024]; ins = inside[r:r + 1024]; bb = bs[r:r + 1024]; col = COL[np.maximum(f, 0)].astype(np.float32)
    for c in range(3):
        v = 255.0 - (255.0 - col[..., c]) * bb if ground == "white" else col[..., c] * bb
        img[r:r + 1024, :, c] = np.where(ins, v, 255.0).astype(np.uint8)
del full, bs, inside
os.makedirs(outdir, exist_ok=True)
Image.fromarray(img).save(os.path.join(outdir, f"wedge-{ground}.png")); print("wedge picture", W, "x", H, flush=True)

# the wedge averaged down by two (so the projection adds no sampling patterns), then projected onto D
h2, w2 = H // 2, W // 2; half = np.empty((h2, w2, 3), dtype=np.uint8)
for r in range(0, h2, 512):
    blk = img[2 * r:2 * min(r + 512, h2), :2 * w2].astype(np.float32)
    half[r:r + blk.shape[0] // 2] = blk.reshape(blk.shape[0] // 2, 2, w2, 2, 3).mean(axis=(1, 3)).round().astype(np.uint8)
del img
# D: the two bodies farthest apart at (-1/2, 0) and (1/2, 0), the third at (x, y), x >= 0, y >= 0, (x + 1/2)^2 + y^2 <= 1.
# Stereographic projection of the shape sphere from the collision of bodies 1 and 2, scaled by sqrt(3)/2; the wedge
# picture is the Lambert equal-area projection from the equilateral point (see picture_anosova.py for the check).
Wd, Hd = K // 2 + 1, int(K * math.sqrt(3) / 2) + 1
X, Y = np.meshgrid(np.arange(Wd) / K, (Hd - 1 - np.arange(Hd)) / K)
inD = (X + 0.5) ** 2 + Y ** 2 <= 1
Xs, Ys = X * 2 / math.sqrt(3), Y * 2 / math.sqrt(3); r2 = Xs ** 2 + Ys ** 2
s1 = (1 - r2) / (1 + r2); s2 = -2 * Xs / (1 + r2); s3 = 2 * Ys / (1 + r2)
k = np.sqrt(2 / (1 + s3)); u = s1 * k; v = s2 * k
px = np.clip(np.rint(u / math.sqrt(2) * w2).astype(np.int64), 0, w2 - 1)
py = np.clip(np.rint(-v / math.sqrt(2) * w2).astype(np.int64), 0, h2 - 1)
out = np.full((Hd, Wd, 3), 255, dtype=np.uint8); out[inD] = half[py[inD], px[inD]]
Image.fromarray(out).save(os.path.join(outdir, f"anosova-{ground}.png")); print("Anosova picture", Wd, "x", Hd)
