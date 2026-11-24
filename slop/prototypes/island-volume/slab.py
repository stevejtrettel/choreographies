# Slab slice of the island's 4D region in the İ = 0 section: keep the torus points with x′ within δ of
# a value and |ẋ′| < δ, plot their (y′, ẏ′). Two conditions on each 2-torus leave a few points per
# torus; all tori together fill a 2D cut of the 4D region, gaps where tori are missing (resonances).
# Color: the start's distance from the progenitor on the starts map (inner tori dark, outer bright).
# Run: python3 slop/prototypes/island-volume/slab.py   →  output/section/slab-slice.png
import json, numpy as np, matplotlib
matplotlib.use("Agg"); import matplotlib.pyplot as plt

D = "output/section/survey/island/"
X0 = 0.07700356293284
rows = [json.loads(l) for l in open(D + "results.jsonl") if l.strip()]
stable = [r for r in rows if r["stopped"] == "returns" and r["phase"] in ("grid", "fine")]
P = []  # x′, y′, ẋ′, ẏ′, start distance
for r in stable:
    t = np.fromfile(f"{D}orbits/{r['id']}.bin", dtype=np.float32).reshape(-1, 4)
    keep = (np.abs(t[:, 2]) < 0.002) & (np.abs(t[:, 0] - X0) < 0.006)  # loose prefilter
    if keep.any():
        d = np.hypot(r["x"] - X0, r["y"])
        P.append(np.column_stack([t[keep], np.full(keep.sum(), d)]))
P = np.vstack(P)
rx, rxd = 0.0868 - 0.0647, 2 * 0.0458  # ranges of x′, ẋ′ over all tori
offsets = [-0.004, -0.002, 0.0, 0.002]
fig, axs = plt.subplots(1, len(offsets), figsize=(5 * len(offsets), 5.4), facecolor="#1b1a18")
for ax, o in zip(axs, offsets):
    dx, dv = 0.004 * rx, 0.004 * rxd
    s = P[(np.abs(P[:, 0] - (X0 + o)) < dx) & (np.abs(P[:, 2]) < dv)]
    ax.set_facecolor("#1b1a18")
    ax.scatter(s[:, 1], s[:, 3], c=s[:, 4], s=0.6, cmap="viridis", vmin=0, vmax=P[:, 4].max(), linewidths=0)
    ax.set_title(f"x′ = x₀ {'+' if o >= 0 else '−'} {abs(o):.3f},  ẋ′ ≈ 0    ({len(s):,} points)", color="#ece7dc", fontsize=10)
    ax.set_xlabel("y′", color="#8a8376", style="italic"); ax.set_ylabel("ẏ′", color="#8a8376", style="italic")
    ax.tick_params(colors="#8a8376", labelleft=False, labelbottom=False)
    for sp in ax.spines.values(): sp.set_color("#4d483f")
    ax.set_xlim(-0.04, 0.041); ax.set_ylim(-0.024, 0.024)
fig.suptitle("Island tori cut by a thin slab (x′ fixed, ẋ′ = 0): the (y′, ẏ′) cross-section · color: start's distance from the progenitor",
             color="#bfb8aa", fontsize=11)
fig.tight_layout(); fig.savefig("output/section/slab-slice.png", dpi=150, facecolor=fig.get_facecolor())
print(len(P), "points in prefilter")
