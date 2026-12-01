# What a web viewer would show: a picture made only from the tiles of web_tiles.py, coloured as the page would.
#   python escape-engine/experiments/web_preview.py <output name of web_tiles.py> <variant> <zoom> [disk]
#   -> output/escape-engine/pictures/web-<name>-<variant>-z<zoom>.png   the wedge
#      with `disk`: also ...-disk.png, the wedge unfolded to the whole disk by the symmetries (equal masses)
# Index in the tiles (see web_tiles.py): 0 outside, 1 sea, 2 black, 3 + 8(k-1) + j body k with stretch bucket j.
# Colours: palette.py; brightness of bucket j from the same curve as the pictures (1 at j = 0, DARK at the last).
import sys, os, glob, math
import numpy as np
from PIL import Image
from palette import RANK, BLACK, DARK
Image.MAX_IMAGE_PIXELS = None
name, variant, z = sys.argv[1], sys.argv[2], int(sys.argv[3]); disk = len(sys.argv) > 4 and sys.argv[4] == "disk"
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
d = os.path.join(root, "web", name, variant, str(z)); tiles = {}
for f in glob.glob(os.path.join(d, "*.png")):
    x, y = map(int, os.path.basename(f)[:-4].split("_")); tiles[(x, y)] = np.asarray(Image.open(f))
T = max(t.shape[0] for t in tiles.values()); W = (max(x for x, _ in tiles) + 1) * T; H = (max(y for _, y in tiles) + 1) * T
idx = np.zeros((H, W), dtype=np.uint8)
for (x, y), t in tiles.items(): idx[y * T:y * T + t.shape[0], x * T:x * T + t.shape[1]] = t
SEA = (26, 28, 34)                                        # the sea: one flat dark value, a little lighter than black
def lut(perm=(1, 2, 3)):
    "index -> colour, with body k drawn in the colour of body perm[k-1]"
    L = np.zeros((256, 3), dtype=np.uint8); L[0] = (255, 255, 255); L[1] = SEA; L[2] = BLACK
    for k in (1, 2, 3):
        for j in range(8):
            b = 1.0 - (1.0 - DARK) * min(1.0, (j + 0.5) / 8) if j > 0 else 1.0
            L[3 + 8 * (k - 1) + j] = [round(c * b) for c in RANK[perm[k - 1] - 1]]
    return L
wedge = lut()[idx]; ys, xs = np.where(idx > 0); wedge = wedge[:ys.max() + 1, :xs.max() + 1]
out = os.path.join(root, "pictures", f"web-{name}-{variant}-z{z}")
Image.fromarray(wedge).save(out + ".png"); print("wedge", wedge.shape[1], "x", wedge.shape[0], "from", len(tiles), "tiles,", sum(os.path.getsize(f) for f in glob.glob(os.path.join(d, "*.png"))) // 1024, "kB of PNG")
if disk:
    # unfold: each point of the disk is carried into the wedge -60 < theta < 0 by a relabelling of the bodies; the
    # relabelling is found from the triangle itself (equal masses): sort out which pair is farthest and which end
    # the third body is nearer, as in figure_atlas.py, then read the wedge and relabel the escaper back.
    import itertools
    N = 2 ** z; S = 2 * N
    res = np.zeros((S, S, 3), dtype=np.uint8); luts = {p: lut((p[0] + 1, p[1] + 1, p[2] + 1)) for p in itertools.permutations(range(3))}
    xs_ = (np.arange(S) + 0.5) / S * 2 * math.sqrt(2) - math.sqrt(2)
    for r0 in range(0, S, 256):                             # in strips of rows, to keep the memory small
        ys_ = math.sqrt(2) - (np.arange(r0, min(S, r0 + 256)) + 0.5) / S * 2 * math.sqrt(2)
        X, Y = np.meshgrid(xs_, ys_); inside = X * X + Y * Y < 1.9999
        u = np.where(inside, X, 0.0); v = np.where(inside, Y, -0.5)
        rho2 = u * u + v * v; phi = np.sqrt(np.maximum(0, 1 - rho2 / 4)); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
        Z1 = np.sqrt(np.maximum(1e-300, (1 + s1) / 2)); Z2 = (s2 - 1j * s3) / (2 * Z1); dd = Z1 / math.sqrt(0.5); e = Z2 / math.sqrt(2 / 3)
        q = [dd / 2 + 0j, -dd / 2 + 0j, e]
        strip = np.zeros(X.shape + (3,), dtype=np.uint8); done = np.zeros(X.shape, dtype=bool)
        for p in itertools.permutations(range(3)):
            q1, q2, q3 = q[p[0]], q[p[1]], q[p[2]]
            A1 = math.sqrt(0.5) * (q1 - q2); A2 = math.sqrt(2 / 3) * (q3 - (q1 + q2) / 2); I = np.abs(A1) ** 2 + np.abs(A2) ** 2
            rot = np.conj(A1) / np.maximum(np.abs(A1), 1e-300); A1 = np.abs(A1) / np.sqrt(I); A2 = A2 * rot / np.sqrt(I)
            t1 = 2 * A1 ** 2 - 1; w = 2 * A1 * A2; t2 = w.real; t3 = np.abs(w.imag); ph = np.sqrt(np.maximum(1e-300, (1 + t3) / 2))
            a = np.rint(t1 / ph / math.sqrt(2) * N).astype(np.int64); b = np.rint(-(t2 / ph) / math.sqrt(2) * N).astype(np.int64)
            ok = inside & ~done & (a >= 0) & (a < idx.shape[1]) & (b >= 0) & (b < idx.shape[0])
            k = np.where(ok, idx[np.clip(b, 0, idx.shape[0] - 1), np.clip(a, 0, idx.shape[1] - 1)], 0)
            hit = ok & (k > 0); strip[hit] = luts[p][k[hit]]; done |= hit
        strip[~inside] = 255; strip[inside & ~done] = SEA; res[r0:r0 + strip.shape[0]] = strip
    Image.fromarray(res).save(out + "-disk.png"); print("disk", S, "x", S)
