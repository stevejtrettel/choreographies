# Two island orbits' section points side by side, each in its own colour, and a third panel with their starts marked
# on the island (Steve 2026-12-07). Panels 1-2: the plain projection of the section points (section_points.jl) onto
# (x', x'', y'), each coordinate centred and scaled by its spread, seen from above at 55 degrees, darker nearer the eye
# (as picture_section_donut.py with PROJECT=1). Panel 3: the clipped Agekyan-Anosova island picture
# (picture_sweep_anosova.py, the skipped interior drawn black like the stable starts), each start a dot in its orbit's
# colour. A start's place in D: the D point mapping to its disc point, by grid search then Newton on the D -> disc map.
# Colours: purple and crimson, not the bodies' blue / green / orange.
#   python slop/escape-run/picture_section_pair.py
import os, json, math, numpy as np
from PIL import Image, ImageDraw, ImageFont
Image.MAX_IMAGE_PIXELS = None
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
S = os.path.join(root, "runs", "masses-2-3-4", "section-examples-100k")
ORBITS = [  # start: (L, a, b) lattice, or ("D", x, y) in D (= the island render's coordinates); title; dark, light colour
    # 2026-12-07, Steve: both deep inside the island, from the Dec 6 render's pass 1 (frequencies on the whole island;
    # the sweep measured them only near the edge). Depth = grid steps (h 1.25e-4) to the nearest escaping start; max 59.
    (("D", "0.073625", "0.008250"), "Quasi-periodic (deep inside)", (60, 20, 110), (205, 190, 238)),    # depth 56, drift -9.4
    (("D", "0.069250", "0.010250"), "Chaotic band (inside)", (150, 15, 45), (245, 190, 200)),          # depth 26, drift -2.9 (render) / -3.3 (here); (0.067625, 0.013500): depth 14, drift -2.3 / -2.8
]
P_ = 700; M = 60; TILT = 55

raw = [2, 3, 4]; M3 = [x * 3 / sum(raw) for x in raw]; m1, m2, m3 = M3
mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
def disc(T):                                           # as picture_sweep_anosova.py: body 2 left, 3 right, 1 over D
    T = np.asarray(T, complex); q = [T, np.full(T.shape, -0.5 + 0j), np.full(T.shape, 0.5 + 0j)]
    Z1 = math.sqrt(mu1) * (q[0] - q[1]); Z2 = math.sqrt(mu2) * (q[2] - (m1 * q[0] + m2 * q[1]) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi
def in_D(L, a, b, box):
    h = math.sqrt(2) / 2 ** L; u, v = a * h, b * h
    xs, ys = np.meshgrid(np.linspace(box[0], box[1], 600), np.linspace(box[2], box[3], 600)); T = xs + 1j * ys
    U, V = disc(T); i = np.argmin((U - u) ** 2 + (V - v) ** 2); t = T.flat[i]
    for _ in range(30):
        U, V = disc([t]); g = 1e-9
        Ux, Vx = disc([t + g]); Uy, Vy = disc([t + 1j * g])
        J = np.array([[(Ux - U)[0] / g, (Uy - U)[0] / g], [(Vx - V)[0] / g, (Vy - V)[0] / g]])
        dx = np.linalg.solve(J, [u - U[0], v - V[0]]); t = t + dx[0] + 1j * dx[1]
    err = math.hypot(disc([t])[0][0] - u, disc([t])[1][0] - v) / h
    return t, err

def font(s):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()
def projected(d, x0, y0, P, dark, light):
    z = lambda c: (c - c.mean()) / c.std()
    X = np.stack([z(P[:, 0]), z(P[:, 2]), z(P[:, 1])], 1); X = X / np.percentile(np.abs(X), 99.5)
    c, s = math.cos(math.radians(TILT)), math.sin(math.radians(TILT))
    Y = X[:, 1] * c - X[:, 2] * s; Z = X[:, 1] * s + X[:, 2] * c; zn = (Z - Z.min()) / np.ptp(Z); sc = 0.45 * P_ / 1.1
    d.rectangle([x0, y0, x0 + P_, y0 + P_], outline=(170, 170, 170), width=2)
    for i in np.argsort(Z):
        g = zn[i]; col = tuple(int(v) for v in (np.array(light) * (1 - g) + np.array(dark) * g))
        px = x0 + P_ / 2 + X[i, 0] * sc; py = y0 + P_ / 2 - Y[i] * sc; d.ellipse([px - 1.7, py - 1.7, px + 1.7, py + 1.7], fill=col)

G = json.load(open(os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-clip.json")))
isl = Image.open(os.path.join(root, "pictures", "2-3-4-sweep-15-anosova-reasons-clip-black.png")).convert("RGB")
k = P_ / max(isl.size); isl_s = isl.resize((round(isl.width * k), round(isl.height * k)), Image.LANCZOS)
box = (G["X0"] + G["left"] / G["K"], G["X0"] + (G["right"] + 1) / G["K"], G["Y1"] - (G["bottom"] + 1) / G["K"], G["Y1"] - G["top"] / G["K"])

im = Image.new("RGB", (3 * P_ + 4 * M, P_ + 2 * M), "white"); d = ImageDraw.Draw(im); y0 = M
tag = lambda st: "-".join(map(str, st[1:] if st[0] == "D" else st))
for i, (st, title, dark, light) in enumerate(ORBITS):
    P = np.loadtxt(os.path.join(S, f"section-{tag(st)}.txt")); x0 = M + i * (P_ + M)
    projected(d, x0, y0, P, dark, light); d.text((x0, y0 - 12), title, fill=dark, font=font(30), anchor="ls")
x0 = M + 2 * (P_ + M); im.paste(isl_s, (x0, y0)); d.rectangle([x0, y0, x0 + isl_s.width, y0 + isl_s.height], outline=(170, 170, 170), width=2)
d.text((x0, y0 - 12), "Where they start in the island", fill=(16, 19, 26), font=font(30), anchor="ls")
for st, title, dark, light in ORBITS:
    if st[0] == "D": t, err = complex(float(st[1]), float(st[2])), 0.0
    else: t, err = in_D(*st, box)
    col = (t.real - G["X0"]) * G["K"] - 0.5 - G["left"]; row = (G["Y1"] - t.imag) * G["K"] - 0.5 - G["top"]
    print(f"{title}: start {st} -> D ({t.real:.6f}, {t.imag:.6f}), clip pixel ({col:.0f}, {row:.0f}); map error {err:.1e} lattice spacings")
    px, py = x0 + col * k, y0 + row * k
    d.ellipse([px - 13, py - 13, px + 13, py + 13], fill="white"); d.ellipse([px - 9, py - 9, px + 9, py + 9], fill=dark)
out = os.path.join(root, "pictures", "2-3-4-section-pair-island.png"); im.save(out); print(out, im.size)
