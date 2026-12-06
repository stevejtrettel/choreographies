# The whole hemisphere for one mass ratio, turned the same way for every ratio, on a white ground (2026-12-05).
#   python escape-engine/experiments/picture_hemisphere.py <m1,m2,m3> <runner file under runs/> <level> <output name> [size, default 1200] [outline]
#   -> output/escape-engine/pictures/<output name>.png
# Orientation. The disk is the upper half of the mass-weighted shape sphere seen from its pole (equal-area), as the
# engine computes it, but built on the pair (heaviest, middle) with the lightest as third body (ties by body order),
# whatever the engine's own numbering; then mirrored and turned so that
#   - the collision of the heaviest and the middle body is at the top of the rim,
#   - the Agekyan-Anosova piece with the heaviest at (-1/2, 0), the middle at (1/2, 0) and the lightest inside hangs
#     below the centre with the handedness of D as drawn: equilateral end at the centre, its x = 0 edge going
#     down, the collision of the lightest with the middle body down and to the right.
# A change of the pair only turns the mass-weighted sphere about its pole (or mirrors it), so this is the computed
# disk turned by an angle that depends on the masses. Each pixel shows the nearest computed lattice point, the
# uncomputed part filled by the symmetries of the masses as in export_disk.py. No start is recomputed.
# Colour by mass rank (palette.py): lightest blue, middle red-orange, heaviest green. Not decided: white. A decided
# point fades toward white with P = grid spacing x sideways stretch (palette.stretch_brightness).
# The spacing used is the map's (level given), not the point's name level: see the brief, 2026-12-05.
import sys, os, math, itertools
import numpy as np
from PIL import Image, ImageDraw
from palette import for_masses, stretch_brightness
raw = [float(x) for x in sys.argv[1].split(",")]; M = [x * 3 / sum(raw) for x in raw]
path, L, out = sys.argv[2], int(sys.argv[3]), sys.argv[4]; S = int(sys.argv[5]) if len(sys.argv) > 5 else 1200
outline = "outline" in sys.argv[6:]; SS = 2                                 # SS: samples per pixel each way, averaged
geometric = "geometric" in sys.argv[6:]     # the disk of the geometric sphere (triangles by shape alone, the equilateral one at the centre),
                                            # the same for every ratio: the piece is exactly the sector from -90 to -30 degrees
COL, _ = for_masses(raw)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
PERMS = [p for p in itertools.permutations(range(3)) if all(raw[p[i]] == raw[i] for i in range(3))]
LIGHT, MID, HEAVY = sorted(range(3), key=lambda i: (raw[i], i))
print(f"masses {raw}: heaviest body {HEAVY + 1}, middle body {MID + 1}, lightest body {LIGHT + 1}; {len(PERMS)} relabelling(s)")

def start_triangle(u, v, m):       # src/startmap.jl, for masses m = (first of the pair, second of the pair, third body)
    m1, m2, m3 = m; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
    rho2 = u * u + v * v; phi = np.sqrt(np.maximum(0, 1 - rho2 / 4)); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = np.sqrt(np.maximum(1e-300, (1 + s1) / 2)); Z2 = (s2 - 1j * s3) / (2 * Z1)
    d = Z1 / math.sqrt(mu1); e = Z2 / math.sqrt(mu2); c = -(m3 / (m1 + m2 + m3)) * e
    return [c + m2 / (m1 + m2) * d, c - m1 / (m1 + m2) * d, c + e]
def weighted_point(q1, q2, q3):    # its inverse in the engine's own numbering, as in export_disk.py
    m1, m2, m3 = M; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
    Z1 = math.sqrt(mu1) * (q1 - q2); Z2 = math.sqrt(mu2) * (q3 - (m1 * q1 + m2 * q2) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi
def triangle_at(X, Y):             # picture point (X right, Y up, radius sqrt 2) -> the triangle, in the engine's numbering
    qr = start_triangle(-Y, -X, (1.0, 1.0, 1.0) if geometric else (M[HEAVY], M[MID], M[LIGHT]))   # mirrored and turned: see the head of the file
    q = [None, None, None]; q[HEAVY], q[MID], q[LIGHT] = qr; return q

N = 2 ** L; h = math.sqrt(2) / N
grid = np.full((2 * N + 1, 2 * N + 1), -1, dtype=np.int8); pg = np.full((2 * N + 1, 2 * N + 1), np.inf, dtype=np.float32)
name_b, map_b = [], []                                                    # brightness by the name level's spacing / by the map's
for line in open(os.path.join(root, "runs", path), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > L: continue
    l = int(c[0]); s = 2 ** (L - l); esc = c[3] == "escaped"; sw = float("inf") if c[13] in ("NaN", "nan") else float(c[13])
    grid[int(c[2]) * s + N, int(c[1]) * s + N] = int(c[4]) if esc else 0; pg[int(c[2]) * s + N, int(c[1]) * s + N] = h * sw
    if esc: name_b.append(math.sqrt(2) / 2 ** l * sw); map_b.append(h * sw)
bn = stretch_brightness(np.array(name_b)); bm = stretch_brightness(np.array(map_b))
print(f"{int((grid >= 0).sum())} computed points at level {L}, {len(map_b)} escaped. Brightness (1 = full colour, 0.32 = palest): "
      f"mean {bm.mean():.3f} with the map's spacing, {bn.mean():.3f} with the name level's; they differ at {100 * (bn != bm).mean():.1f}% of escaped points, "
      f"by more than 0.1 at {100 * (np.abs(bn - bm) > 0.1).mean():.1f}%; full colour at {100 * (bm == 1).mean():.1f}% / {100 * (bn == 1).mean():.1f}%")

def lookup(q):                     # the escaping body (engine numbering; 0 not decided, -1 no data) and P, for triangles q
    res = np.full(q[0].shape, -1, dtype=np.int8); P = np.full(q[0].shape, np.inf, dtype=np.float32)
    for near in (0, 1):            # the lattice point itself, then its neighbours (points on symmetry lines are not starts)
        for p in PERMS:
            todo = res < 0
            if not todo.any(): return res, P
            u, v = weighted_point(q[p[0]][todo], q[p[1]][todo], q[p[2]][todo])
            a = np.rint(u / h).astype(np.int64); b = np.rint(v / h).astype(np.int64)
            best = np.full(a.shape, -1, dtype=np.int8); bp = np.full(a.shape, np.inf, dtype=np.float32)
            for db, da in (((0, 0),) if near == 0 else ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1))):
                ib = np.clip(b + db, -N, N) + N; ia = np.clip(a + da, -N, N) + N; k = grid[ib, ia]; take = (best < 0) & (k >= 0)
                bp = np.where(take, pg[ib, ia], bp); best = np.where(take, k, best)
            back = np.array([0, p[0] + 1, p[1] + 1, p[2] + 1], dtype=np.int8)
            res[todo] = np.where(best >= 0, back[np.maximum(best, 0)], -1).astype(np.int8); P[todo] = bp
    return res, P

T = S * SS; R2 = math.sqrt(2); acc = np.zeros((S, S, 3), dtype=np.float32); cnt = np.zeros(4, dtype=np.int64); nodata = 0
xs = ((np.arange(T) + 0.5) / T * 2 - 1) * R2
for r0 in range(0, T, 256 * SS):
    ys = (1 - (np.arange(r0, min(r0 + 256 * SS, T)) + 0.5) / T * 2) * R2; X, Y = np.meshgrid(xs, ys); ins = X * X + Y * Y < 2
    rgb = np.full(X.shape + (3,), 255.0, dtype=np.float32)
    if ins.any():
        k, P = lookup(triangle_at(X[ins], Y[ins])); nodata += int((k < 0).sum()); cnt += np.bincount(np.maximum(k, 0), minlength=4)[:4]
        bs = np.where(k > 0, stretch_brightness(P), 0.0)[:, None]
        rgb[ins] = 255.0 - (255.0 - COL[np.maximum(k, 0)].astype(np.float32)) * bs
    acc[r0 // SS:r0 // SS + len(ys) // SS] = rgb.reshape(len(ys) // SS, SS, S, SS, 3).mean(axis=(1, 3))
img = acc.round().astype(np.uint8)

# where the Agekyan-Anosova piece (heaviest left, middle right, lightest inside) lies in this picture
xo = ((np.arange(S) + 0.5) / S * 2 - 1) * R2; X, Y = np.meshgrid(xo, -xo); ins = X * X + Y * Y < 2
q = triangle_at(np.where(ins, X, 0.0), np.where(ins, Y, -0.5)); d = lambda i, j: np.abs(q[i] - q[j])
piece = ins & (d(HEAVY, MID) >= d(HEAVY, LIGHT)) & (d(HEAVY, MID) >= d(MID, LIGHT)) & (d(LIGHT, MID) < d(LIGHT, HEAVY))
rim = piece & (X * X + Y * Y > 2 * 0.985 ** 2); ang = np.degrees(np.arctan2(Y[rim], X[rim]))
print(f"the piece: {100 * piece.sum() / ins.sum():.2f}% of the disk; on the rim from {ang.min():.1f} to {ang.max():.1f} degrees "
      f"(equal masses: -90 to -30); centroid ({X[piece].mean():.3f}, {Y[piece].mean():.3f})")
pil = Image.fromarray(img)
if outline:
    e = np.zeros(piece.shape, dtype=bool); e[:, 1:] |= piece[:, 1:] != piece[:, :-1]; e[1:, :] |= piece[1:, :] != piece[:-1, :]
    arr = np.array(pil); arr[e & ins] = (40, 40, 40); pil = Image.fromarray(arr)
    ImageDraw.Draw(pil).ellipse([0, 0, S - 1, S - 1], outline=(40, 40, 40), width=1)
os.makedirs(os.path.join(root, "pictures"), exist_ok=True); pil.save(os.path.join(root, "pictures", out + ".png"))
tot = int(cnt.sum())
print(f"saved {out}.png {S} x {S}; samples with no data {nodata}; not decided {100 * cnt[0] / tot:.1f}%, bodies 1/2/3 "
      f"{100 * cnt[1] / tot:.1f} / {100 * cnt[2] / tot:.1f} / {100 * cnt[3] / tot:.1f}%")
