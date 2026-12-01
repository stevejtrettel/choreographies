# One Agekyan-Anosova domain per mass ratio, at the resolution of the data: the heaviest body at the left end
# (-1/2, 0), the middle one at the right end (1/2, 0), the lightest one at (x, y) over D (Steve, 2026-11-30).
# Ties go by body order. D: x >= 0, y >= 0, (x + 1/2)^2 + y^2 <= 1.
#   python escape-engine/experiments/export_anosova.py <m1,m2,m3> <runner file under runs/> <level> <output png> [K | measure]
# K = pixels per unit length of D (the picture is K/2 wide and K*sqrt(3)/2 high). Without K it is chosen from the
# data: the map from D to the computed disk stretches unevenly, and K is set so that on 90% of D a pixel step is no
# more than one lattice spacing of the run's level (the remaining 10%, near the collision corner (1/2, 0) and the
# arc, are the most stretched; there neighbouring pixels skip lattice points). Each pixel shows the nearest computed
# lattice point, relabelled by mass symmetry as in figure_atlas.py / export_disk.py. No start is recomputed.
import sys, os, math, itertools
import numpy as np
from PIL import Image
from palette import for_masses
raw = [float(x) for x in sys.argv[1].split(",")]; M = [x * 3 / sum(raw) for x in raw]
path, L, out = sys.argv[2], int(sys.argv[3]), sys.argv[4]; arg = sys.argv[5] if len(sys.argv) > 5 else None
COL, _ = for_masses(raw)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
m1, m2, m3 = M; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
PERMS = [p for p in itertools.permutations(range(3)) if all(raw[p[i]] == raw[i] for i in range(3))]
order = sorted(range(3), key=lambda i: (raw[i], i))                                   # lightest, middle, heaviest
LEFT, RIGHT, INSIDE = order[2], order[1], order[0]
print(f"masses {raw}: heaviest body {LEFT + 1} at the left end, body {RIGHT + 1} at the right, lightest body {INSIDE + 1} inside")

def weighted_point(q1, q2, q3):    # as in figure_atlas.py
    Z1 = math.sqrt(mu1) * (q1 - q2); Z2 = math.sqrt(mu2) * (q3 - (m1 * q1 + m2 * q2) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi
def triangle(T):
    q = [None, None, None]; q[LEFT] = np.full(T.shape, -0.5 + 0j); q[RIGHT] = np.full(T.shape, 0.5 + 0j); q[INSIDE] = T; return q

N = 2 ** L; h = math.sqrt(2) / N
# the stretch of the map D -> disk, in lattice spacings per unit of D, on a fine grid of D
g = 1e-4; xs, ys = np.meshgrid(np.linspace(0.002, 0.498, 400), np.linspace(0.002, 0.864, 700)); ok = (xs + 0.5) ** 2 + ys ** 2 <= 0.995
T = (xs + 1j * ys)[ok]
u0, v0 = weighted_point(*triangle(T)); ux, vx = weighted_point(*triangle(T + g)); uy, vy = weighted_point(*triangle(T + 1j * g))
J = np.stack([np.stack([(ux - u0) / g, (uy - u0) / g], -1), np.stack([(vx - v0) / g, (vy - v0) / g], -1)], -2)
smax = np.linalg.svd(J, compute_uv=False)[:, 0] / h          # lattice spacings crossed per unit of D, along the most stretched direction
pc = {p: float(np.percentile(smax, p)) for p in (50, 75, 90, 95, 99)}
print("K needed for one lattice spacing per pixel on this share of D: " + ", ".join(f"{p}% {v:.0f}" for p, v in pc.items()))
if arg == "measure": sys.exit()
K = int(arg) if arg else int(math.ceil(pc[90] / 100) * 100)

grid = np.full((2 * N + 1, 2 * N + 1), -1, dtype=np.int8)
for line in open(os.path.join(root, "runs", path), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > L: continue
    s = 2 ** (L - int(c[0])); grid[int(c[2]) * s + N, int(c[1]) * s + N] = int(c[4]) if c[3] == "escaped" else 0

def colour_of(q):                  # as in figure_atlas.py
    res = np.full(q[0].shape, -1, dtype=np.int8)
    for near in (0, 1):
        for p in PERMS:
            todo = res < 0
            if not todo.any(): return res
            u, v = weighted_point(q[p[0]][todo], q[p[1]][todo], q[p[2]][todo])
            a = np.rint(u / h).astype(np.int64); b = np.rint(v / h).astype(np.int64)
            best = np.full(a.shape, -1, dtype=np.int8)
            for db, da in (((0, 0),) if near == 0 else ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1))):
                k = grid[np.clip(b + db, -N, N) + N, np.clip(a + da, -N, N) + N]; best = np.where(best < 0, k, best)
            back = np.array([0, p[0] + 1, p[1] + 1, p[2] + 1], dtype=np.int8)
            res[todo] = np.where(best >= 0, back[np.maximum(best, 0)], -1).astype(np.int8)
    return res

Wd, Hd = K // 2 + 1, int(K * math.sqrt(3) / 2) + 1
img = np.full((Hd, Wd), -1, dtype=np.int8); X = np.arange(Wd) / K; CH = 512
for r0 in range(0, Hd, CH):
    Y = (Hd - 1 - np.arange(r0, min(r0 + CH, Hd))) / K; x, y = np.meshgrid(X, Y)
    ins = (x + 0.5) ** 2 + y ** 2 <= 1
    blk = img[r0:r0 + len(Y)]; blk[ins] = colour_of(triangle((x + 1j * y)[ins]))
yy, xx = np.meshgrid((Hd - 1 - np.arange(Hd)) / K, X, indexing="ij"); D = (xx + 0.5) ** 2 + yy ** 2 <= 1
rgb = np.full((Hd, Wd, 3), 255, dtype=np.uint8); m = D & (img >= 0); rgb[m] = COL[img[m]]
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True); Image.fromarray(rgb).save(out, optimize=True)
cnt = [int((img[D] == k).sum()) for k in range(4)]; tot = sum(cnt)
print(f"saved {out}: K {K}, {Wd} x {Hd}; pixels in D {int(D.sum())}, with no data {int((D & (img < 0)).sum())}; "
      f"not decided {100 * cnt[0] / tot:.1f}%, bodies 1/2/3 {100 * cnt[1] / tot:.1f} / {100 * cnt[2] / tot:.1f} / {100 * cnt[3] / tot:.1f}%")
