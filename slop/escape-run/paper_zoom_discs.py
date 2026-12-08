# The paper's whole discs with the zoom figure's outer square drawn on them (Steve 2026-12-07: the discs stay as they
# are in the paper; the zoom panels are turned to line up with them). The square is exactly the first panel of the row
# in paper_zoom_figure.py (same turn, same crop), placed on the disc picture by picture_paper_disc.py's page map:
# page point (X, Y) of the unit disc = R(alpha)(u, v) / sqrt(2); pixel ((X + 1) / 2 S, (1 - Y) / 2 S).
#   python slop/escape-run/paper_zoom_discs.py   -> output/escape-engine/pictures/paper/<disc>-zoom-square.png
import os, sys, math, importlib.util
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("pf", os.path.join(here, "paper_zoom_figure.py"))
pf = importlib.util.module_from_spec(spec); spec.loader.exec_module(pf)
DISCS = {"Equal masses 1:1:1": "escape-disc-1-1-1-stable", "1:2:2": "escape-disc-1-2-2-stable"}
for label, alpha, panels in pf.ROWS:
    T = pf.Turn(alpha); n = len(panels); crops = [None] * n
    for i in reversed(range(n)):
        if panels[i][1]: crops[i] = pf.fit(T, pf.window(*panels[i][1]), crops[i + 1] if i < n - 1 else None)
    disc = DISCS[label]; D = pf.on_white(Image.open(os.path.join(pf.root, "pictures", "paper", disc + ".png")).convert("RGBA"))
    S = D.width; X0, X1, Y0, Y1 = [c / math.sqrt(2) for c in crops[0]]
    r = [(X0 + 1) / 2 * S, (1 - Y1) / 2 * S, (X1 + 1) / 2 * S, (1 - Y0) / 2 * S]
    d = ImageDraw.Draw(D); d.rectangle(r, outline="white", width=13); d.rectangle(r, outline=(16, 19, 26), width=6)   # thickened (Steve)
    out = os.path.join(pf.root, "pictures", "paper", disc + "-zoom-square.png"); D.save(out)
    print(f"{label}: square {r[2] - r[0]:.0f} px of {S} at ({r[0]:.0f}, {r[1]:.0f}) -> {out}")
