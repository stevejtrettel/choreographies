# Frequency maps of the stable starts (NOTES.md §15): the 𝒞₂ plane of Simó's fig. 2, each stable
# start colored by its slow frequency, its fast frequency, and the two-frequency drift (chaos).
#   python3 slop/prototypes/eight-demo/naff-maps.py
# Reads output/eight-section/survey/demo/naff.json (naff-survey.ts) and map.bin (pack-map.ts, for the
# grey background of lost starts). Writes output/eight-section/naff-maps.png and a zoom near E.

import json, os
import numpy as np
import matplotlib
matplotlib.use("agg")
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
DEMO = os.path.join(HERE, "../../../output/eight-section/survey/demo")
OUT = os.path.join(HERE, "../../../output/eight-section")
G = dict(x0=0.35, y0=0.95, step=0.0025, nx=441, ny=201)
E = (0.7494421910777922, 1.1501789857502276)

rows = json.load(open(os.path.join(DEMO, "naff.json")))
cells = np.fromfile(os.path.join(DEMO, "map.bin"), dtype=np.float32).reshape(G["ny"], G["nx"], 2)


def grid(key):
    a = np.full((G["ny"], G["nx"]), np.nan)
    for r in rows:
        v = r[key]
        if v is None:
            continue
        i, j = round((r["x"] - G["x0"]) / G["step"]), round((r["y"] - G["y0"]) / G["step"])
        if 0 <= i < G["nx"] and 0 <= j < G["ny"]:
            a[j, i] = v
    return a


def background(ax):
    it = cells[:, :, 0]
    t = np.where(it >= 5000, 0.35, 0.05 + 0.2 * np.log1p(np.maximum(it, 0)) / np.log1p(5000))
    ax.imshow(t, origin="lower", cmap="gray", vmin=0, vmax=1, extent=ext, interpolation="nearest", aspect="auto")


s = G["step"] / 2
ext = (G["x0"] - s, G["x0"] + (G["nx"] - 1) * G["step"] + s, G["y0"] - s, G["y0"] + (G["ny"] - 1) * G["step"] + s)
slow, fast, drift = grid("slow"), grid("fast"), grid("drift")
log_slow = np.log10(slow)

panels = [
    ("slow frequency  (log₁₀ turns per return)", log_slow, "viridis", np.nanpercentile(log_slow, [2, 98])),
    ("fast frequency  (turns per return)", fast, "plasma", np.nanpercentile(fast, [10, 90])),
    ("chaos: log₁₀ drift of (fast, slow) between halves", drift, "magma", (-10, -3)),
]


def figure(xlim, ylim, name, title):
    fig, axes = plt.subplots(3, 1, figsize=(10, 13), facecolor="#1a1a19")
    for ax, (label, data, cmap, (lo, hi)) in zip(axes, panels):
        ax.set_facecolor("#1a1a19")
        background(ax)
        im = ax.imshow(data, origin="lower", cmap=cmap, vmin=lo, vmax=hi, extent=ext, interpolation="nearest", aspect="auto")
        ax.plot(*E, "o", color="#e6550d", ms=4)
        ax.set_xlim(*xlim); ax.set_ylim(*ylim)
        ax.set_title(label, color="#f0efec", fontsize=11, loc="left")
        ax.tick_params(colors="#c3c2b7", labelsize=8)
        for sp in ax.spines.values():
            sp.set_color("#55544f")
        ax.set_xlabel("ẋ₃", color="#c3c2b7"); ax.set_ylabel("ẏ₃", color="#c3c2b7")
        cb = fig.colorbar(im, ax=ax, fraction=0.03, pad=0.01)
        cb.ax.tick_params(colors="#c3c2b7", labelsize=8)
    fig.suptitle(title, color="#f0efec", fontsize=13, x=0.06, ha="left")
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, name), dpi=130, facecolor=fig.get_facecolor())
    plt.close(fig)
    print("wrote", os.path.normpath(os.path.join(OUT, name)))


n2 = int(np.sum(~np.isnan(slow)))
figure((0.35, 1.45), (1.0, 1.4), "naff-maps.png", f"Frequencies of the stable starts ({n2} with two frequencies); grey: lost (lighter = lasted longer)")
figure((0.55, 1.05), (1.05, 1.3), "naff-maps-zoom.png", "Zoom: the main zone around E")
