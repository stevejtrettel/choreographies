# The whole disk (the upper hemisphere of the mass-weighted shape sphere, seen from its pole, equal-area) at full
# resolution: one pixel per lattice point of the run's uniform level, enlarged by a whole factor to a common size.
#   python escape-engine/experiments/export_disk.py <m1,m2,m3> <runner file under runs/> <level> <output png> [size, default 4097]
# Only a fundamental part is computed (wedge, lower half or whole disk). Every other lattice point is coloured as in
# figure_atlas.py: the bodies are relabelled by a permutation that leaves the masses unchanged until the triangle falls
# on a computed lattice point, and the escaper is relabelled back (the mirror image has the same escaper). Points on
# symmetry lines, which are not starts, take a neighbour's colour. No start is recomputed; no colour is interpolated.
# Colours by mass rank (palette.py): lightest blue, middle red-orange, heaviest green; not decided near-black; outside white.
import sys, os, math, itertools
import numpy as np
from PIL import Image
from palette import for_masses
raw = [float(x) for x in sys.argv[1].split(",")]; M = [x * 3 / sum(raw) for x in raw]
path, L, out = sys.argv[2], int(sys.argv[3]), sys.argv[4]; SIZE = int(sys.argv[5]) if len(sys.argv) > 5 else 4097
COL, _ = for_masses(raw)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
m1, m2, m3 = M; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
PERMS = [p for p in itertools.permutations(range(3)) if all(raw[p[i]] == raw[i] for i in range(3))]

def start_triangle(u, v):          # as in figure_atlas.py (src/startmap.jl)
    rho2 = u * u + v * v; phi = np.sqrt(np.maximum(0, 1 - rho2 / 4)); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = np.sqrt(np.maximum(1e-300, (1 + s1) / 2)); Z2 = (s2 - 1j * s3) / (2 * Z1)
    d = Z1 / math.sqrt(mu1); e = Z2 / math.sqrt(mu2); c = -(m3 / (m1 + m2 + m3)) * e
    return [c + m2 / (m1 + m2) * d, c - m1 / (m1 + m2) * d, c + e]
def weighted_point(q1, q2, q3):    # its inverse, as in figure_atlas.py
    Z1 = math.sqrt(mu1) * (q1 - q2); Z2 = math.sqrt(mu2) * (q3 - (m1 * q1 + m2 * q2) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi

N = 2 ** L; grid = np.full((2 * N + 1, 2 * N + 1), -1, dtype=np.int8)                 # [b + N, a + N]
for line in open(os.path.join(root, "runs", path), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > L: continue
    s = 2 ** (L - int(c[0])); grid[int(c[2]) * s + N, int(c[1]) * s + N] = int(c[4]) if c[3] == "escaped" else 0
computed = int((grid >= 0).sum()); print(f"masses {raw}: {len(PERMS)} relabelling(s); {computed} computed points at level {L}")

def colour_of(q, stats):
    res = np.full(q[0].shape, -1, dtype=np.int8)
    for near in (0, 1):
        for p in PERMS:
            todo = res < 0
            if not todo.any(): return res
            u, v = weighted_point(q[p[0]][todo], q[p[1]][todo], q[p[2]][todo])
            a = np.rint(u / math.sqrt(2) * N).astype(np.int64); b = np.rint(v / math.sqrt(2) * N).astype(np.int64)
            if near == 0: stats["off"] = max(stats["off"], float(np.max(np.abs(np.hypot(u / math.sqrt(2) * N - a, v / math.sqrt(2) * N - b)), initial=0)))
            best = np.full(a.shape, -1, dtype=np.int8)
            for db, da in (((0, 0),) if near == 0 else ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1))):
                k = grid[np.clip(b + db, -N, N) + N, np.clip(a + da, -N, N) + N]; best = np.where(best < 0, k, best)
            back = np.array([0, p[0] + 1, p[1] + 1, p[2] + 1], dtype=np.int8)
            sub = np.where(best >= 0, back[np.maximum(best, 0)], -1).astype(np.int8)
            if near == 1: stats["neighbour"] += int((sub >= 0).sum())
            res[todo] = sub
    return res

# every lattice point of the open disk a^2 + b^2 < N^2, row by row (v from top to bottom)
img = np.full((2 * N + 1, 2 * N + 1), -1, dtype=np.int8); stats = {"off": 0.0, "neighbour": 0}
A = np.arange(-N, N + 1); CH = 256
for r0 in range(0, 2 * N + 1, CH):
    B = N - np.arange(r0, min(r0 + CH, 2 * N + 1)); a, b = np.meshgrid(A, B)
    ins = a * a + b * b < N * N
    if not ins.any(): continue
    q = start_triangle(a[ins] / N * math.sqrt(2), b[ins] / N * math.sqrt(2))
    blk = img[r0:r0 + len(B)]; blk[ins] = colour_of(q, stats)
disk = (A[None, :] ** 2 + A[:, None] ** 2) < N * N
nin = int(disk.sum()); missing = int(((img < 0) & disk).sum())
print(f"disk lattice points {nin}; from a neighbour (symmetry lines) {stats['neighbour']}; with no data {missing}; "
      f"largest distance of a mapped point from its lattice point {stats['off']:.1e} spacings")
rgb = np.full(img.shape + (3,), 255, dtype=np.uint8); rgb[img >= 0] = COL[img[img >= 0]]
f = SIZE // (2 * N + 1)
if f > 1: rgb = np.repeat(np.repeat(rgb, f, axis=0), f, axis=1)
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
Image.fromarray(rgb).save(out, optimize=True)
cnt = [int((img == k).sum()) for k in range(4)]; tot = sum(cnt)
print(f"saved {out}: {rgb.shape[1]} x {rgb.shape[0]} (factor {f}); not decided {100 * cnt[0] / tot:.1f}%, bodies 1/2/3 "
      f"{100 * cnt[1] / tot:.1f} / {100 * cnt[2] / tot:.1f} / {100 * cnt[3] / tot:.1f}%")
