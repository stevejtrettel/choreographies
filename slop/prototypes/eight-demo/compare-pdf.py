# The comparison with Simó as a PDF (NOTES.md §10): his figs. 2, 5, 6 next to ours.
#   python3 slop/prototypes/eight-demo/simo-figs.py      # his figures, cropped from the paper
#   node slop/prototypes/eight-demo/compare-tori.ts      # our tori at his iterate counts
#   node slop/prototypes/eight-demo/pack-map.ts          # our survival map
#   python3 slop/prototypes/eight-demo/compare-pdf.py
# Writes output/eight-section/simo-comparison.pdf (with argument bw: simo-comparison-bw.pdf, black on white). Ours in the demo's colors (dark panels, light
# survivors, grey lost starts lighter the longer they lasted, blue tori), his as scanned.

import os
import numpy as np
import matplotlib
matplotlib.use("pdf")
import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages
from matplotlib.image import imread

HERE = os.path.dirname(os.path.abspath(__file__))
DEMO = os.path.join(HERE, "../../../output/eight-section/survey/demo")
import sys
BW = "bw" in sys.argv[1:]  # black on white, like Simó's figures
OUT = os.path.join(HERE, "../../../output/eight-section/simo-comparison" + ("-bw" if BW else "") + ".pdf")

BG, FG, INK, TORUS = ("white", "black", "black", "black") if BW else ("#1a1a19", "#f0efec", "#55544f", "#4a9be8")
plt.rcParams.update({"font.family": "serif", "font.size": 8, "axes.titlesize": 9, "pdf.fonttype": 42})

DATA = [  # Simó p. 214: v₃ on 𝒞₂, iterates; his frames read off figs. 5, 6: left (ẋ₂, ẏ₂), right (ẋ₃, ẏ₃)
    (1, 0.74, 1.1525, 10000, (-0.39, -0.36, -0.584, -0.566), (0.74, 0.758, 1.147, 1.154)),
    (2, 0.7325, 1.155, 10000, (-0.4, -0.355, -0.59, -0.56), (0.73, 0.76, 1.147, 1.156)),
    (3, 0.78, 1.18, 20000, (-0.5, -0.28, -0.62, -0.53), (0.66, 0.84, 1.12, 1.18)),
    (4, 0.8, 1.17, 10000, (-0.46, -0.3, -0.6, -0.555), (0.68, 0.82, 1.13, 1.17)),
    (5, 0.9, 1.28, 30000, (-0.8, 0.0, -0.75, -0.45), (0.4, 1.1, 1.0, 1.3)),
]
CITE = ("C. Simó, Dynamical properties of the figure eight solution of the three-body problem, "
        "Contemp. Math. 292 (2002), 209–228.")


def paper(ax, name):
    ax.imshow(imread(os.path.join(DEMO, name)), cmap="gray", interpolation="lanczos")
    ax.axis("off")


def dark(ax, frame):
    x0, x1, y0, y1 = frame
    ax.set_facecolor(BG)
    ax.set_xlim(x0, x1); ax.set_ylim(y0, y1)
    for s in ax.spines.values():
        s.set_color(INK)
    ax.tick_params(colors="black", labelsize=6.5, length=2.5)
    ax.xaxis.set_major_locator(matplotlib.ticker.MaxNLocator(5))
    ax.yaxis.set_major_locator(matplotlib.ticker.MaxNLocator(5))


def torus(ax, pts, i, j, frame, label):
    dark(ax, frame)
    ax.plot(pts[:, i], pts[:, j], ".", ms=0.9, mew=0, color=TORUS, rasterized=True)
    if BW: ax.tick_params(direction="in")
    ax.set_xlabel(label[0], labelpad=2); ax.set_ylabel(label[1], labelpad=4)


def header(fig, title, sub=None):
    fig.text(0.05, 0.955, title, fontsize=12, weight="bold")
    if sub:
        fig.text(0.05, 0.93, sub, fontsize=8, color="#444")
    fig.text(0.05, 0.02, CITE, fontsize=6.5, color="#666", style="italic")


with PdfPages(OUT) as pdf:
    # Page 1: fig. 2.
    fig = plt.figure(figsize=(11, 8.5))
    header(fig, "Figure eight: our computation vs. Simó (2002)",
           "Left: Simó's figures (scanned). Right: ours, in color, same frames; tori at his iterate counts. "
           "Section $\\mathcal{C}$: collinear passages; map: every 6th; h = −1/2, c = 0, equal masses.")
    fig.text(0.05, 0.875, "Fig. 2: the main zone of stability — starts on $\\mathcal{C}_2$ (v₁ = v₂ = −½v₃) by v₃ = (ẋ₃, ẏ₃) "
             "surviving 30 000 passages", fontsize=10)
    a = fig.add_axes([0.04, 0.17, 0.45, 0.66]); paper(a, "simo-fig2.png"); a.set_title("Simó, fig. 2", loc="left")
    b = fig.add_axes([0.56, 0.32, 0.4, 0.4 * 11 / 8.5 / 1.45])  # his frame is about 1.45 : 1
    G = dict(x0=0.35, y0=0.95, step=0.0025, nx=441, ny=201)
    cells = np.fromfile(os.path.join(DEMO, "map.bin"), dtype=np.float32).reshape(G["ny"], G["nx"], 2)
    it = cells[:, :, 0]
    t = (it >= 5000).astype(float) if BW else np.where(it >= 5000, 1.0, 0.08 + 0.3 * np.log1p(np.maximum(it, 0)) / np.log1p(5000))
    fg, bg = (np.array(matplotlib.colors.to_rgb(c)) for c in (FG, BG))
    img = bg + t[:, :, None] * (fg - bg)
    s = G["step"] / 2
    dark(b, (0.35, 1.45, 1.0, 1.4))
    b.imshow(img, origin="lower", interpolation="nearest", aspect="auto",
             extent=(G["x0"] - s, G["x0"] + (G["nx"] - 1) * G["step"] + s, G["y0"] - s, G["y0"] + (G["ny"] - 1) * G["step"] + s))
    b.set_xlim(0.35, 1.45); b.set_ylim(1.0, 1.4)
    b.set_xticks(np.arange(0.4, 1.41, 0.2)); b.set_yticks(np.arange(1.0, 1.41, 0.1))  # his ticks
    b.set_xlabel("ẋ₃"); b.set_ylabel("ẏ₃")
    b.set_title("ours: white survives, grey lost (lighter = lasted longer); grid 0.0025", loc="left")
    pdf.savefig(fig, dpi=300); plt.close(fig)

    # Pages 2–6: one data point per page, his row (fig. 5 or 6) on top, ours below at the same size.
    for n, x, y, iters, left, right in DATA:
        fig = plt.figure(figsize=(11, 8.5))
        header(fig, f"Fig. {6 if n == 5 else 5}: data {n}" + (" (the fun torus)" if n == 5 else ""),
               f"v₃ = ({x}, {y}) on $\\mathcal{{C}}_2$, {iters:,} map iterates. Projections of the iterates on $\\mathcal{{C}}$: "
               "left (ẋ₂, ẏ₂), right (ẋ₃, ẏ₃). Top: Simó. Bottom: ours.")
        name = "simo-fig6.png" if n == 5 else f"simo-fig5-row{n}.png"
        im = imread(os.path.join(DEMO, name)); A = im.shape[1] / im.shape[0]
        W = 0.8; H = W * 11 / A / 8.5  # block height (page fraction) with his aspect
        a = fig.add_axes([0.1, 0.89 - H, W, H]); paper(a, name)
        fig.text(0.05, 0.89 - H / 2, "Simó", rotation=90, va="center", fontsize=10, weight="bold")
        pts = np.fromfile(os.path.join(DEMO, f"compare-data{n}.bin"), dtype=np.float32).reshape(-1, 4)
        top = 0.89 - H - 0.05
        lm, bm, gap = 0.06, 0.05, 0.07
        w = (W - lm - gap) / 2
        torus(fig.add_axes([0.1 + lm, top - H + bm, w, H - bm]), pts, 0, 1, left, ("ẋ₂", "ẏ₂"))
        torus(fig.add_axes([0.1 + lm + w + gap, top - H + bm, w, H - bm]), pts, 2, 3, right, ("ẋ₃", "ẏ₃"))
        fig.text(0.05, top - H / 2, "ours", rotation=90, va="center", fontsize=10, weight="bold", color=TORUS)
        pdf.savefig(fig, dpi=300); plt.close(fig)

print("wrote", os.path.normpath(OUT))
