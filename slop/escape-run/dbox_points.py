# The lattice points of one level whose start lies in a square of the Agekyan-Anosova domain D (masses 2:3:4; mass 3 at
# (-1/2, 0), mass 4 at (1/2, 0), mass 2 at (x, y): the island-fates picture's coordinates). For zooms asked for in D
# (Steve 2026-12-07: a possible mini-island at (0.0912107151512, 0.0180702150350)). The square maps to a tilted,
# slightly curved patch of the run's disc; only lattice points inside it are listed (the bounding rectangle would cost
# about twice as much). Each point's D coordinates come from Newton on the D -> disc map (picture_sweep_anosova.disc).
#   python slop/escape-run/dbox_points.py x0 y0 r L <out file>
# -> <out file>: "a b" per line at level L; prints the a/b bounding box (for uniform_patch.jl, which takes POINTS=<file>)
import sys, math, numpy as np
x0, y0, r, L, out = float(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
raw = [2, 3, 4]; M = [x * 3 / sum(raw) for x in raw]; m1, m2, m3 = M
mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
def disc(T):
    T = np.asarray(T, complex); q = [T, np.full(T.shape, -0.5 + 0j), np.full(T.shape, 0.5 + 0j)]
    Z1 = math.sqrt(mu1) * (q[0] - q[1]); Z2 = math.sqrt(mu2) * (q[2] - (m1 * q[0] + m2 * q[1]) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi
h = math.sqrt(2) / 2 ** L
xs, ys = np.meshgrid(np.linspace(x0 - r, x0 + r, 201), np.linspace(y0 - r, y0 + r, 201)); U, V = disc(xs + 1j * ys)
A0, A1, B0, B1 = int(np.floor(U.min() / h)) - 1, int(np.ceil(U.max() / h)) + 1, int(np.floor(V.min() / h)) - 1, int(np.ceil(V.max() / h)) + 1
g = 1e-8; c = complex(x0, y0); u0, v0 = disc([c]); ux, vx = disc([c + g]); uy, vy = disc([c + 1j * g])
J = np.array([[(ux - u0)[0] / g, (uy - u0)[0] / g], [(vx - v0)[0] / g, (vy - v0)[0] / g]]); Ji = np.linalg.inv(J)
n = 0; worst = 0.0
with open(out, "w") as f:
    for a in range(A0, A1 + 1):
        b = np.arange(B0, B1 + 1); du, dv = a * h - u0[0], b * h - v0[0]
        T = c + (Ji[0, 0] * du + Ji[0, 1] * dv) + 1j * (Ji[1, 0] * du + Ji[1, 1] * dv)
        for _ in range(4):                               # Newton with the centre's Jacobian (converges: the map is nearly linear here)
            U, V = disc(T); eu, ev = a * h - U, b * h - V
            T = T + (Ji[0, 0] * eu + Ji[0, 1] * ev) + 1j * (Ji[1, 0] * eu + Ji[1, 1] * ev)
        U, V = disc(T); worst = max(worst, float(np.max(np.hypot(U - a * h, V - b * h))) / h)
        k = (np.abs(T.real - x0) <= r) & (np.abs(T.imag - y0) <= r)
        for bb in b[k]: f.write(f"{a} {bb}\n"); n += 1
print(f"level {L}: {n} points in the D square ({x0} +- {r}, {y0} +- {r}); bounding box a {A0}..{A1}, b {B0}..{B1} "
      f"({(A1 - A0 + 1) * (B1 - B0 + 1)}); Newton residual at most {worst:.1e} spacings")
