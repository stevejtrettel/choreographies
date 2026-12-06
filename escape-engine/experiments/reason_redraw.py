# Redraw the pictures of saved reason maps (output/escape-engine/reasons/*.npz) in the current palette.REASON colours,
# without recomputing anything (2026-12-06: the colours changed to avoid the bodies' blue, green and orange).
#   python escape-engine/experiments/reason_redraw.py [name ...]      (no names: every saved map)
import sys, os, glob
import numpy as np
from PIL import Image
from palette import REASON
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine", "reasons")
names = sys.argv[1:] or sorted(os.path.basename(f)[:-4] for f in glob.glob(os.path.join(root, "*.npz")))
for name in names:
    code = np.load(os.path.join(root, name + ".npz"))["code"]; H, W = code.shape; s = max(1, 1024 // max(W, H))
    Image.fromarray(np.repeat(np.repeat(REASON[code][::-1], s, 0), s, 1)).save(os.path.join(root, name + ".png"))
    print("redrawn", name)
