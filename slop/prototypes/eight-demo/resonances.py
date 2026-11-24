# Resonances of the stable starts (NOTES.md §16): for each start's (fast, slow) from naff.json, the
# lowest-order integer relation k·fast + j·slow = m with |k·fast + j·slow − m| < TOL, order |k| + |j|
# ≤ MAX_ORDER, (k, j) ≠ (0, 0). A generic torus has none at low order; a locked (resonant) one does.
#   python3 slop/prototypes/eight-demo/resonances.py
# Writes output/eight-section/resonances.png (order map next to the chaos map, both windows) and
# prints the most common relations.

import json, os
from collections import Counter
import numpy as np
import matplotlib
matplotlib.use("agg")
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
DEMO = os.path.join(HERE, "../../../output/eight-section/survey/demo")
OUT = os.path.join(HERE, "../../../output/eight-section")
G = dict(x0=0.35, y0=0.95, step=0.0025, nx=441, ny=201)
E = (0.7494421910777922, 1.1501789857502276)
TOL, MAX_ORDER = 1e-6, 30

rows = [r for r in json.load(open(os.path.join(DEMO, "naff.json"))) if r["slow"] is not None]
f = np.array([r["fast"] for r in rows]); s = np.array([r["slow"] for r in rows])

# All (k, j) up to the max order, lowest order first; keep one sign (k > 0, or k = 0 and j > 0).
pairs = sorted({(k, j) for k in range(0, MAX_ORDER + 1) for j in range(-MAX_ORDER, MAX_ORDER + 1)
                if (k, j) != (0, 0) and abs(k) + abs(j) <= MAX_ORDER and (k > 0 or j > 0)}, key=lambda p: (abs(p[0]) + abs(p[1]), p))
order = np.full(len(rows), np.nan); rel = [None] * len(rows)
for k, j in pairs:
    v = k * f + j * s
    hit = (np.abs(v - np.round(v)) < TOL) & np.isnan(order)
    order[hit] = abs(k) + abs(j)
    for i in np.nonzero(hit)[0]:
        rel[i] = (k, j, int(round(v[i])))

print(f"{len(rows)} starts; with a relation of order ≤ {MAX_ORDER} at tol {TOL}: {int(np.sum(~np.isnan(order)))}")
for (k, j, m), n in Counter(r for r in rel if r).most_common(15):
    print(f"  {k}·fast {'+' if j >= 0 else '−'} {abs(j)}·slow = {m}: {n} starts")

# Sanity: how many relations would random (fast, slow) pairs of the same spread satisfy?
rng = np.random.default_rng(0)
fr, sr = rng.choice(f, len(f)) + rng.uniform(-1e-3, 1e-3, len(f)), rng.choice(s, len(s)) * rng.uniform(0.9, 1.1, len(s))
chance = np.zeros(len(f), bool)
for k, j in pairs:
    v = k * fr + j * sr; chance |= np.abs(v - np.round(v)) < TOL
print(f"chance level (shuffled frequencies): {int(chance.sum())}")


def grid(vals):
    a = np.full((G["ny"], G["nx"]), np.nan)
    for r, v in zip(rows, vals):
        i, j = round((r["x"] - G["x0"]) / G["step"]), round((r["y"] - G["y0"]) / G["step"])
        if 0 <= i < G["nx"] and 0 <= j < G["ny"]:
            a[j, i] = v
    return a


cells = np.fromfile(os.path.join(DEMO, "map.bin"), dtype=np.float32).reshape(G["ny"], G["nx"], 2)
st = cells[:, :, 0] >= 5000
half = G["step"] / 2
ext = (G["x0"] - half, G["x0"] + (G["nx"] - 1) * G["step"] + half, G["y0"] - half, G["y0"] + (G["ny"] - 1) * G["step"] + half)
drift = grid([r["drift"] if r["drift"] is not None else np.nan for r in rows])
ordg = grid(order)

fig, axes = plt.subplots(2, 2, figsize=(16, 9), facecolor="#1a1a19")
for col, (xl, yl) in enumerate([((0.35, 1.45), (1.0, 1.4)), ((0.55, 1.05), (1.05, 1.3))]):
    for row in range(2):
        ax = axes[row, col]; ax.set_facecolor("#1a1a19")
        ax.imshow(np.where(st, 0.3, 0.1), origin="lower", cmap="gray", vmin=0, vmax=1, extent=ext, interpolation="nearest", aspect="auto")
        if row == 0:
            im = ax.imshow(ordg, origin="lower", cmap="turbo_r", vmin=2, vmax=MAX_ORDER, extent=ext, interpolation="nearest", aspect="auto")
            ax.set_title(f"lowest resonance order |k|+|j| with k·fast + j·slow ∈ ℤ (±{TOL:g}); light grey: none", color="#f0efec", fontsize=10, loc="left")
        else:
            im = ax.imshow(drift, origin="lower", cmap="magma", vmin=-10, vmax=-3, extent=ext, interpolation="nearest", aspect="auto")
            ax.set_title("chaos: log₁₀ frequency drift", color="#f0efec", fontsize=10, loc="left")
        ax.plot(*E, "o", color="#e6550d", ms=4)
        ax.set_xlim(*xl); ax.set_ylim(*yl)
        ax.tick_params(colors="#c3c2b7", labelsize=8)
        for sp in ax.spines.values():
            sp.set_color("#55544f")
        cb = fig.colorbar(im, ax=ax, fraction=0.03, pad=0.01); cb.ax.tick_params(colors="#c3c2b7", labelsize=8)
fig.tight_layout()
fig.savefig(os.path.join(OUT, "resonances.png"), dpi=120, facecolor=fig.get_facecolor())
print("wrote", os.path.normpath(os.path.join(OUT, "resonances.png")))
