# One escape disc for the paper, to the Mac's instructions of 2026-12-05 (the escape page that matches the
# cylinder-set page disc for disc). The Mac draws rim, dots and labels; this draws only the escape picture.
#   python escape-engine/experiments/picture_paper_disc.py <m1,m2,m3> <runner file under runs/ | wedge14f> <level> <name> [size, default 1600]
#   -> output/escape-engine/pictures/paper/<name>.png  (RGBA, transparent outside the disc, which touches all four sides)
#      output/escape-engine/pictures/paper/<name>.txt  (what was drawn, and where the special points are on the page)
# Projection: the run's own disc (Lambert equal-area picture of the upper half of the mass-weighted shape sphere,
# seen from its pole), only turned and, if needed, flipped. Not re-centred on the equilateral point.
# Paper names of the bodies: sort by (mass, body number); the first is paper body 1, the second 3, the third 2.
# Colours: paper 1 (lightest) blue #2a78d6, paper 3 (second lightest) green #1baf7a, paper 2 (heaviest) orange #eb6834.
# (This is not palette.for_masses, which gives the middle body red-orange and the heaviest green.)
# Orientation: collision of paper bodies 1 and 3 at the top; going clockwise the next is that of 1 and 2. A page
# point (X, Y) of the unit disc with angle phi reads the run's disc at angle theta(1,3) + sigma (phi - 90 degrees),
# radius sqrt(2) r.
# Each pixel: SS x SS samples averaged; each sample the nearest lattice point after the mass symmetries (as
# export_disk.py). Not decided: white. A decided point fades toward white by palette.stretch_brightness of
# P = spacing x sideways stretch, the spacing being that of the block the point is drawn in (the map's level for a
# uniform run), not that of the point's name level.
# wedge14f: the equal-mass map subdivided to level 14, read from output/escape-engine/export/equal-wedge14f-picture-data
# (export_picture_data.sh) and averaged down to level-11 cells first (each cell the mean of 8 x 8 level-14 pixels
# centred on its lattice point), so no detail is skipped between samples.
import sys, os, math, itertools
import numpy as np
from PIL import Image
from palette import stretch_brightness
raw = [float(x) for x in sys.argv[1].split(",")]; M = [x * 3 / sum(raw) for x in raw]
path, L, name = sys.argv[2], int(sys.argv[3]), sys.argv[4]; S = int(sys.argv[5]) if len(sys.argv) > 5 else 1600; SS = 3
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
outdir = os.path.join(root, "pictures", "paper"); os.makedirs(outdir, exist_ok=True)
log = []
def say(s): print(s, flush=True); log.append(s)
PERMS = [p for p in itertools.permutations(range(3)) if all(raw[p[i]] == raw[i] for i in range(3))]
LIGHT, MID, HEAVY = sorted(range(3), key=lambda i: (raw[i], i))
PAPER = {LIGHT: 1, MID: 3, HEAVY: 2}                                        # engine body index -> paper name
BODY = {1: LIGHT, 3: MID, 2: HEAVY}                                         # paper name -> engine body index
COLOUR = np.zeros((3, 3), dtype=np.float32)                                 # by engine body index
COLOUR[LIGHT] = (0x2a, 0x78, 0xd6); COLOUR[MID] = (0x1b, 0xaf, 0x7a); COLOUR[HEAVY] = (0xeb, 0x68, 0x34)
m1, m2, m3 = M; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)

def start_triangle(u, v):          # src/startmap.jl
    rho2 = u * u + v * v; phi = np.sqrt(np.maximum(0, 1 - rho2 / 4)); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = np.sqrt(np.maximum(1e-300, (1 + s1) / 2)); Z2 = (s2 - 1j * s3) / (2 * Z1)
    d = Z1 / math.sqrt(mu1); e = Z2 / math.sqrt(mu2); c = -(m3 / (m1 + m2 + m3)) * e
    return [c + m2 / (m1 + m2) * d, c - m1 / (m1 + m2) * d, c + e]
def disc_point(q1, q2, q3):        # its inverse (the mirror image of a triangle goes to the same point); safe at collisions
    Z1 = math.sqrt(mu1) * (q1 - q2); Z2 = math.sqrt(mu2) * (q3 - (m1 * q1 + m2 * q2) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; s1 = (np.abs(Z1) ** 2 - np.abs(Z2) ** 2) / I; w = 2 * np.conj(Z1) * Z2 / I
    k = np.sqrt(2 / (1 + np.abs(w.imag))); return s1 * k, w.real * k

# ---- the special points in the run's disc, and the turn ----
def collision(i, j):
    q = [0j, 0j, 0j]; q[3 - i - j] = 1 + 0j; return disc_point(*[np.array(x) for x in q])
def euler(mid):                    # the collinear central configuration with engine body `mid` between the other two
    a, c = [i for i in range(3) if i != mid]; ma, mb, mc = M[a], M[mid], M[c]
    roots = np.roots([ma + mb, 3 * ma + 2 * mb, 3 * ma + mb, -(mb + 3 * mc), -(2 * mb + 3 * mc), -(mb + mc)])
    rho = [r.real for r in roots if abs(r.imag) < 1e-12 and r.real > 0]; assert len(rho) == 1; rho = rho[0]
    x = [0.0, 0.0, 0.0]; x[a] = 0.0; x[mid] = 1.0; x[c] = 1.0 + rho
    cm = sum(M[i] * x[i] for i in range(3)) / 3
    acc = [sum(M[j] * (x[j] - x[i]) / abs(x[j] - x[i]) ** 3 for j in range(3) if j != i) for i in range(3)]
    far = max(range(3), key=lambda i: abs(x[i] - cm)); lam = -acc[far] / (x[far] - cm)       # acceleration = -lam (x - centre of mass) for all three?
    err = max(abs(acc[i] + lam * (x[i] - cm)) for i in range(3)) / max(abs(v) for v in acc)
    return disc_point(*[np.array(complex(v)) for v in x]), err
ang = lambda p: math.degrees(math.atan2(float(p[1]), float(p[0])))
th = {(a, b): ang(collision(BODY[a], BODY[b])) for a, b in ((1, 3), (1, 2), (2, 3))}
cw = lambda sg, t: (-sg * (t - th[(1, 3)])) % 360                            # degrees clockwise from the top on the page
SIGMA = 1 if cw(1, th[(1, 2)]) < cw(1, th[(2, 3)]) else -1
def to_page(p):
    t = math.atan2(float(p[1]), float(p[0])); r = math.hypot(float(p[0]), float(p[1])) / math.sqrt(2)
    f = math.pi / 2 + SIGMA * (t - math.radians(th[(1, 3)])); return r * math.cos(f), r * math.sin(f)
say(f"{name}.png: masses {sys.argv[1]} in the run's body order; run {path}, level {L}; {S} x {S} px")
say(f"  run body -> paper name: " + ", ".join(f"{i + 1} -> {PAPER[i]}" for i in range(3)) + f"; relabellings that keep the masses: {len(PERMS)}")
say(f"  collisions in the run's disc (degrees): 1-3 at {th[(1, 3)]:.4f}, 1-2 at {th[(1, 2)]:.4f}, 2-3 at {th[(2, 3)]:.4f}; sigma = {SIGMA:+d}")
say("  page coordinates (X right, Y up, unit disc), bodies by paper name:")
for a, b in ((1, 3), (1, 2), (2, 3)):
    X, Y = to_page(collision(BODY[a], BODY[b])); say(f"    collision {a}-{b}: ({X:+.6f}, {Y:+.6f}), page angle {math.degrees(math.atan2(Y, X)) % 360:.4f}")
for mid in (1, 2, 3):
    p, err = euler(BODY[mid]); X, Y = to_page(p)
    say(f"    Euler point, body {mid} in the middle: ({X:+.6f}, {Y:+.6f}), page angle {math.degrees(math.atan2(Y, X)) % 360:.4f} (central-configuration check {err:.0e})")
X, Y = to_page(disc_point(np.array(0j), np.array(1 + 0j), np.array(0.5 + 1j * math.sqrt(3) / 2))); say(f"    L (equilateral): ({X:+.6f}, {Y:+.6f})")
if "points" in sys.argv[5:]: sys.exit()

# ---- the data as ink: per lattice cell, how much of each body's colour (0 to 1), and how much of the cell has data ----
N = 2 ** L; h = math.sqrt(2) / N
# STABLE=<runner file under runs/> (2026-12-05, for 2:3:4): the map's undecided starts rerun to a later end time
# (rerun_long.jl). Its lines replace the map's; a start still undecided there is STABLE and drawn black (ink index 3).
# UNDECIDED=grey (2026-12-05, Steve): starts undecided at the end time and not marked stable are drawn dark grey (ink index 4).
undecided_grey = os.environ.get("UNDECIDED", "") == "grey"
COLOUR = np.vstack([COLOUR, np.zeros((1, 3), dtype=np.float32), np.full((1, 3), 80, dtype=np.float32)])
ink = np.zeros((2 * N + 1, 2 * N + 1, 5), dtype=np.float32); cover = np.zeros((2 * N + 1, 2 * N + 1), dtype=np.float32)
stable_file = os.environ.get("STABLE", "")
if path != "wedge14f":
    later = {}
    if stable_file:
        for line in open(os.path.join(root, "runs", stable_file), encoding="utf8"):
            if line.startswith("#"): continue
            c = line.split()
            if len(c) >= 21: later[(c[0], c[1], c[2])] = c
    A, B, K, P = [], [], [], []; replaced = 0
    for line in open(os.path.join(root, "runs", path), encoding="utf8"):
        if line.startswith("#"): continue
        c = line.split()
        if len(c) < 21 or int(c[0]) > L: continue
        if (c[0], c[1], c[2]) in later: c = later[(c[0], c[1], c[2])]; replaced += 1
        s = 2 ** (L - int(c[0])); A.append(int(c[1]) * s); B.append(int(c[2]) * s)
        K.append(int(c[4]) if c[3] == "escaped" else 4 if (stable_file and c[3] == "undecided") else 5 if (undecided_grey and c[3] == "undecided") else 0)
        P.append(float("inf") if c[13] in ("NaN", "nan") else h * float(c[13]))
    A = np.array(A) + N; B = np.array(B) + N; K = np.array(K); bs = stretch_brightness(np.array(P))
    cover[B, A] = 1.0; e = (K > 0) & (K < 4); ink[B[e], A[e], K[e] - 1] = bs[e]; st = K == 4; ink[B[st], A[st], 3] = 1.0; ug = K == 5; ink[B[ug], A[ug], 4] = 1.0
    say(f"  drawn: {len(K)} starts up to level {L}, {int(e.sum())} escaped; spacing for the brightness: the map's (level {L})"
        + (f"; {replaced} replaced from {stable_file}, {int(st.sum())} stable (undecided there), drawn black" if stable_file else ""))
else:
    assert L == 11; TARGET = 14; src = os.path.join(root, "export", "equal-wedge14f-picture-data")
    W = 2 ** TARGET; H = (int(math.ceil(2 ** L * math.sqrt(3) / 2)) + 1) * 2 ** (TARGET - L)
    full = np.full((H, W), -1, dtype=np.int8); bsf = np.ones((H, W), dtype=np.float32); total = 0
    for fn in ["levels-up-to-11.txt", "level-12.txt", "level-13.txt", "level-14.txt"]:      # coarse to fine
        Ls, A, B, K, Sw = [], [], [], [], []
        for line in open(os.path.join(src, fn), encoding="utf8"):
            if line[0] == "#": continue
            c = line.split(); Ls.append(int(c[0])); A.append(int(c[1])); B.append(-int(c[2])); K.append(int(c[4]) if c[3] == "escaped" else 4 if (undecided_grey and c[3] == "undecided") else 0)
            Sw.append(float("inf") if c[5] in ("NaN", "nan") else float(c[5]))
        Ls = np.array(Ls); A = np.array(A); B = np.array(B); K = np.array(K, dtype=np.int8); Sw = np.array(Sw); total += len(Ls)
        blk = np.maximum(Ls, L); b = stretch_brightness(math.sqrt(2) / 2.0 ** blk * Sw); pos = 2 ** (TARGET - Ls)
        for lev in np.unique(blk):
            m = blk == lev; s = 2 ** (TARGET - int(lev)); x0 = (A * pos)[m]; y0 = (B * pos)[m]; km = K[m]; bm = b[m]
            for dy in range(s):
                for dx in range(s):
                    yy = y0 + dy; xx = x0 + dx; ok = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W); full[yy[ok], xx[ok]] = km[ok]; bsf[yy[ok], xx[ok]] = bm[ok]
        print(fn, len(Ls), flush=True)
    assert total == 17382331
    for level in range(L, TARGET + 1):
        d = np.loadtxt(os.path.join(src, f"finished-{level}.txt"), dtype=np.int64, ndmin=2); s = 2 ** (TARGET - level)
        x0 = d[:, 0] * s; y0 = -(d[:, 1] + 1) * s
        for dy in range(s):
            for dx in range(s):
                yy = y0 + dy; xx = x0 + dx; ok = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W); bsf[yy[ok], xx[ok]] = 1.0
    f = 2 ** (TARGET - L); rows = H // f + 1; cols = W // f + 1                # cell (row, col) = lattice point (a, b) = (col, -row)
    for r in range(rows):                                                     # level-14 rows 8r-4 .. 8r+3, columns 8c-4 .. 8c+3
        y0, y1 = max(0, f * r - f // 2), min(H, f * r + f // 2)
        if y1 <= y0: continue
        fb = np.full((f, cols * f), -1, dtype=np.int8); bb = np.zeros((f, cols * f), dtype=np.float32)
        fb[:y1 - y0, f // 2:f // 2 + W] = full[y0:y1]; bb[:y1 - y0, f // 2:f // 2 + W] = bsf[y0:y1]
        fb = fb.reshape(f, cols, f); bb = bb.reshape(f, cols, f)
        cover[N - r, N:N + cols] = (fb >= 0).mean(axis=(0, 2))
        for k in (1, 2, 3): ink[N - r, N:N + cols, k - 1] = np.where(fb == k, bb, 0.0).mean(axis=(0, 2))
        if undecided_grey: ink[N - r, N:N + cols, 4] = (fb == 4).mean(axis=(0, 2))       # undecided: grey, by area
    del full, bsf
    say(f"  drawn: {total} starts of the wedge up to level {TARGET} (uniform to 11, subdivided 12 to 14), averaged to level-{L} cells; "
        f"spacing for the brightness: that of the block a point is drawn in (level 11 for the uniform part, else its own level); finished cells full colour")

def lookup(q):                     # ink by engine body, for triangles q; found = False where there is no data
    n = q[0].shape[0]; res = np.zeros((n, 5), dtype=np.float32); found = np.zeros(n, dtype=bool)
    for near in (0, 1):            # the lattice cell itself (at least half of it with data), then also its neighbours
        for p in PERMS:
            todo = ~found
            if not todo.any(): return res, found
            u, v = disc_point(q[p[0]][todo], q[p[1]][todo], q[p[2]][todo])
            a = np.rint(u / h).astype(np.int64); b = np.rint(v / h).astype(np.int64)
            got = np.zeros(a.shape, dtype=bool); val = np.zeros(a.shape + (5,), dtype=np.float32)
            for db, da in (((0, 0),) if near == 0 else ((0, 0), (0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1))):
                ib = np.clip(b + db, -N, N) + N; ia = np.clip(a + da, -N, N) + N; c = cover[ib, ia]
                take = ~got & (c >= 0.5 if near == 0 else c > 0)
                val[take] = ink[ib[take], ia[take]] / c[take][:, None]; got |= take
            back = np.zeros_like(val)
            for k in range(3): back[:, p[k]] = val[:, k]                      # canonical body k is the run's body p[k]
            back[:, 3:] = val[:, 3:]                                          # stable, undecided: no body
            idx = np.where(todo)[0][got]; res[idx] = back[got]; found[idx] = True
    return res, found

T = S * SS; rgba = np.zeros((S, S, 4), dtype=np.uint8); tot = np.zeros(5); nin = 0; nodata = 0; nund = 0
xs = (2 * (np.arange(T) + 0.5) / T - 1); t13 = math.radians(th[(1, 3)])
for r0 in range(0, T, 128 * SS):
    ys = 1 - 2 * (np.arange(r0, min(r0 + 128 * SS, T)) + 0.5) / T; X, Y = np.meshgrid(xs, ys); ins = X * X + Y * Y < 1
    rgb = np.zeros(X.shape + (3,), dtype=np.float32)
    if ins.any():
        r = np.sqrt(X[ins] ** 2 + Y[ins] ** 2); psi = t13 + SIGMA * (np.arctan2(Y[ins], X[ins]) - math.pi / 2)
        w, found = lookup(start_triangle(math.sqrt(2) * r * np.cos(psi), math.sqrt(2) * r * np.sin(psi)))
        nodata += int((~found).sum()); nin += len(r); tot += (w > 0).sum(axis=0); nund += int((w.sum(axis=1) == 0).sum())
        rgb[ins] = 255.0 - ((255.0 - COLOUR)[None, :, :] * w[:, :, None]).sum(axis=1)
    rows = len(ys) // SS; a = ins.reshape(rows, SS, S, SS).mean(axis=(1, 3)); c = rgb.reshape(rows, SS, S, SS, 3).sum(axis=(1, 3)) / np.maximum(a, 1e-9)[..., None] / SS ** 2
    out = rgba[r0 // SS:r0 // SS + rows]; out[..., :3] = np.where(a[..., None] > 0, np.clip(c.round(), 0, 255), 255).astype(np.uint8); out[..., 3] = (a * 255).round().astype(np.uint8)
Image.fromarray(rgba, "RGBA").save(os.path.join(outdir, name + ".png"))
say(f"  samples in the disc {nin}, with no data {nodata}; not decided {100 * nund / nin:.1f}%; escaping body by paper name: "
    + ", ".join(f"{pn} {100 * tot[BODY[pn]] / nin:.1f}%" for pn in (1, 3, 2)) + (" (cells that mix bodies count for each)" if path == "wedge14f" else "") + (f"; stable (black) {100 * tot[3] / nin:.2f}%" if stable_file else "") + (f"; undecided (grey) {100 * tot[4] / nin:.2f}%" if undecided_grey else ""))
open(os.path.join(outdir, name + ".txt"), "w", encoding="utf8").write("\n".join(log) + "\n")
