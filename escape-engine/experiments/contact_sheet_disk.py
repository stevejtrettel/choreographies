# A labelled grid over a uniform disk picture (picture_disk.py), for choosing regions to zoom into later.
#   python escape-engine/experiments/contact_sheet_disk.py <picture name under pictures/, without .png> <runner file under runs/> <level> [tile in pixels, default 256]
#   -> pictures/sheet-<picture name>.png            the picture, at most 8000 px wide, with the grid and tile names
#      experiments/sheet-<picture name>.txt         per tile: its name and its window a0 a1 b0 b1 in that level's
#                                                   coordinates (what adaptive.jl takes when the base is that level)
# The picture was cropped to the points present, so its top-left pixel is (smallest a, largest b) of the file.
# A tile is named by column letter(s) and row number, e.g. H12.
import sys, os, string
import numpy as np
from PIL import Image, ImageDraw, ImageFont
Image.MAX_IMAGE_PIXELS = None
name, path, L = sys.argv[1], sys.argv[2], int(sys.argv[3]); T = int(sys.argv[4]) if len(sys.argv) > 4 else 256
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
amin, bmax = 10 ** 9, -10 ** 9
for line in open(os.path.join(root, "runs", path), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split(None, 3)
    if len(c) < 4 or int(c[0]) > L: continue
    s = 2 ** (L - int(c[0])); amin = min(amin, int(c[1]) * s); bmax = max(bmax, int(c[2]) * s)
full = Image.open(os.path.join(root, "pictures", name + ".png")).convert("RGB"); W, H = full.size; arr = np.asarray(full)
def col(c):
    s = ""
    while True:
        s = string.ascii_uppercase[c % 26] + s; c = c // 26 - 1
        if c < 0: return s
scale = min(1.0, 8000 / W); sheet = full.resize((round(W * scale), round(H * scale)), Image.BOX) if scale < 1 else full.copy(); draw = ImageDraw.Draw(sheet)
try: font = ImageFont.truetype("arial.ttf", max(14, int(T * scale / 6)))
except Exception: font = ImageFont.load_default()
lines = [f"# tile  window a0 a1 b0 b1 in level-{L} coordinates"]
for r in range((H + T - 1) // T):
    for c in range((W + T - 1) // T):
        t = arr[r * T:(r + 1) * T, c * T:(c + 1) * T]
        if (t == 255).all(): continue
        nm = f"{col(c)}{r + 1}"; x0, y0 = c * T * scale, r * T * scale
        draw.rectangle([x0, y0, x0 + T * scale, y0 + T * scale], outline=(255, 255, 255), width=1)
        draw.text((x0 + 5, y0 + 3), nm, fill=(255, 255, 255), font=font, stroke_width=2, stroke_fill=(0, 0, 0))
        lines.append(f"{nm:5s} {amin + c * T} {amin + (c + 1) * T} {bmax - (r + 1) * T} {bmax - r * T}")
sheet.save(os.path.join(root, "pictures", f"sheet-{name}.png"))
open(os.path.join(root, "experiments", f"sheet-{name}.txt"), "w", encoding="utf8").write("\n".join(lines) + "\n")
print(f"{len(lines) - 1} tiles; sheet {sheet.size[0]} x {sheet.size[1]}; top-left pixel is (a, b) = ({amin}, {bmax})")
