# A labelled grid over an adaptive picture, for choosing regions to zoom into later.
#   python escape-engine/experiments/contact_sheet.py <run name> <base level> <target level> [tile in fine pixels, default 1024]
#   reads output/escape-engine/pictures/adaptive-<name>-full.png (picture_adaptive.py; one pixel per target-level point)
#   -> pictures/sheet-<name>.png          the whole picture, at most 8000 px wide, with the grid and tile names
#      pictures/sheet-<name>-tiles/<tile>.png   every tile that has refined points, at full resolution
#      experiments/sheet-<name>.txt       per tile: its name, its window in base-level coordinates (the arguments
#                                         adaptive.jl takes), and how many of its pixels are not black or white
# A tile is named by column letter(s) and row number, e.g. H12. Rows count down from v = 0 at the top.
import sys, os, string
import numpy as np
from PIL import Image, ImageDraw, ImageFont
Image.MAX_IMAGE_PIXELS = None
name = sys.argv[1]; base = int(sys.argv[2]); target = int(sys.argv[3]); T = int(sys.argv[4]) if len(sys.argv) > 4 else 1024
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, "..", "..", "output", "escape-engine")
full = Image.open(os.path.join(root, "pictures", f"adaptive-{name}-full.png")).convert("RGB")
W, H = full.size; k = 2 ** (target - base)
arr = np.asarray(full)
def col(c):
    s = ""
    while True:
        s = string.ascii_uppercase[c % 26] + s; c = c // 26 - 1
        if c < 0: return s
scale = min(1.0, 8000 / W)
sheet = full.resize((round(W * scale), round(H * scale)), Image.BOX); draw = ImageDraw.Draw(sheet)
try: font = ImageFont.truetype("arial.ttf", max(14, int(T * scale / 7)))
except Exception: font = ImageFont.load_default()
tiles = os.path.join(root, "pictures", f"sheet-{name}-tiles"); os.makedirs(tiles, exist_ok=True)
lines = ["# tile  base-level window a0 a1 b0 b1  coloured share of the tile"]
for r in range((H + T - 1) // T):
    for c in range((W + T - 1) // T):
        t = arr[r * T:(r + 1) * T, c * T:(c + 1) * T]
        white = (t == 255).all(axis=2); black = (t.max(axis=2) < 40)
        if white.all(): continue
        nm = f"{col(c)}{r + 1}"
        x0, y0 = c * T * scale, r * T * scale
        draw.rectangle([x0, y0, x0 + T * scale, y0 + T * scale], outline=(255, 255, 255), width=1)
        draw.text((x0 + 6, y0 + 4), nm, fill=(255, 255, 255), font=font, stroke_width=2, stroke_fill=(0, 0, 0))
        share = float((~white & ~black).mean())
        lines.append(f"{nm:5s} {c * T // k} {(c + 1) * T // k} {-(r + 1) * T // k} {-r * T // k}  {share:.3f}")
        Image.fromarray(t).save(os.path.join(tiles, f"{nm}.png"))
sheet.save(os.path.join(root, "pictures", f"sheet-{name}.png"))
open(os.path.join(root, "experiments", f"sheet-{name}.txt"), "w", encoding="utf8").write("\n".join(lines) + "\n")
print(f"{len(lines) - 1} tiles; sheet {sheet.size[0]} x {sheet.size[1]}")
