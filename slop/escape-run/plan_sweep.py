# Plan of the level-15 sweep of the 2:3:4 island-A window (2026-12-06; choices and their data in the brief,
# "choices for the big island-A run"). Reads the level-13 reason map reasons/2-3-4-patch-A-13.npz and writes, under
# output/escape-engine/runs/masses-2-3-4/sweep-15/:
#   plan.txt     one tile per line, in run order: "k a0 a1 b0 b1" in level-15 coordinates, a0 <= a <= a1 (inclusive;
#                neighbouring tiles share no points: a1 = next a0 - 1, except the last row/column, which ends on the
#                window's edge). Order: tiles touching the island (stable components of >= 16 points) first, then by
#                distance from the island, nearest first.
#   skip13.txt   level-13 cells "A B" whose four corners and all their neighbours (margin 1) are stable: their
#                level-15 points (closed cell) are not computed (taken as stable, reason code 9).
#   band13.txt   level-13 lattice points "a b" within 5 steps (4-neighbour) of a stable component of >= 16 points,
#                the components included: a level-15 start undecided at t = 1000 whose nearest level-13 point is
#                listed is rerun to t = 1e4.
#   python slop/escape-run/plan_sweep.py [tile size in level-13 cells, default 64]
import os, sys
import numpy as np
T = int(sys.argv[1]) if len(sys.argv) > 1 else 64
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
out = os.path.join(root, "runs", "masses-2-3-4", "sweep-15"); os.makedirs(out, exist_ok=True)
z = np.load(os.path.join(root, "reasons", "2-3-4-patch-A-13.npz")); c = z["code"]; a0 = int(z["a0"]); b0 = int(z["b0"])
H, W = c.shape
st = (c == 7) | (c == 9)

# stable components (4-neighbour)
lab = np.zeros(c.shape, np.int32); sizes = [0]
for y, x in zip(*np.nonzero(st)):
    if lab[y, x]: continue
    n = len(sizes); lab[y, x] = n; stack = [(y, x)]; s = 0
    while stack:
        p, q = stack.pop(); s += 1
        for dp, dq in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            P, Q = p + dp, q + dq
            if 0 <= P < H and 0 <= Q < W and st[P, Q] and not lab[P, Q]:
                lab[P, Q] = n; stack.append((P, Q))
    sizes.append(s)
sizes = np.array(sizes); big = (lab > 0) & (sizes[lab] >= 16)
print(f"stable components: {len(sizes) - 1}; of >= 16 points: {(sizes[1:] >= 16).sum()} ({big.sum()} points)")

# distance (4-neighbour steps, up to 64) from the big components
d = np.full(c.shape, 10**6, np.int64); d[big] = 0; cur = big.copy()
for k in range(1, 65):
    nxt = cur.copy(); nxt[1:] |= cur[:-1]; nxt[:-1] |= cur[1:]; nxt[:, 1:] |= cur[:, :-1]; nxt[:, :-1] |= cur[:, 1:]
    d[nxt & ~cur] = k; cur = nxt
band = d <= 5
with open(os.path.join(out, "band13.txt"), "w") as f:
    for y, x in zip(*np.nonzero(band)): f.write(f"{x + a0} {y + b0}\n")

# interior cells, margin 1
I = st.copy()
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1):
        sh = np.zeros_like(st); ys = slice(max(dy, 0), H + min(dy, 0)); yd = slice(max(-dy, 0), H + min(-dy, 0))
        xs = slice(max(dx, 0), W + min(dx, 0)); xd = slice(max(-dx, 0), W + min(-dx, 0))
        sh[yd, xd] = st[ys, xs]; I &= sh        # no wrap-around at the window's edge
cell = I[:-1, :-1] & I[1:, :-1] & I[:-1, 1:] & I[1:, 1:]
with open(os.path.join(out, "skip13.txt"), "w") as f:
    for y, x in zip(*np.nonzero(cell)): f.write(f"{x + a0} {y + b0}\n")

# tiles (level-13 cells [A, A + T) x [B, B + T), the last ones closed on the window's edge), ordered
A1, B1 = a0 + W - 1, b0 + H - 1                # last level-13 lattice point of the window
tiles = []
for B in range(b0, B1, T):
    for A in range(a0, A1, T):
        ea = min(A + T, A1); eb = min(B + T, B1)
        sub = d[B - b0:eb - b0 + 1, A - a0:ea - a0 + 1]
        dist = int(sub.min())
        ca, cb = (A + ea) / 2, (B + eb) / 2
        la0, lb0 = 4 * A, 4 * B
        la1 = 4 * ea - 1 if ea < A1 else 4 * A1
        lb1 = 4 * eb - 1 if eb < B1 else 4 * B1
        tiles.append((dist, ca, cb, la0, la1, lb0, lb1))
cy, cx = np.argwhere(big).mean(axis=0); cx += a0; cy += b0
tiles.sort(key=lambda t: (t[0], (t[1] - cx) ** 2 + (t[2] - cy) ** 2))
with open(os.path.join(out, "plan.txt"), "w") as f:
    for k, t in enumerate(tiles): f.write(f"{k} {t[3]} {t[4]} {t[5]} {t[6]}\n")
npts = sum((t[4] - t[3] + 1) * (t[6] - t[5] + 1) for t in tiles)
print(f"tiles: {len(tiles)} of {T} x {T} level-13 cells; level-15 points in the window {npts}; "
      f"skipped level-13 cells {cell.sum()} (~{16 * cell.sum()} level-15 points); band level-13 points {band.sum()}; "
      f"tiles touching the island {sum(t[0] == 0 for t in tiles)}")
