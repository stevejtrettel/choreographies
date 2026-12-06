# Why each lattice point of a map gets its colour (Steve, 2026-12-05: "I'd like to know what makes each pixel that's
# white white, for future work"). One record per lattice point, from the result files alone; nothing is recomputed.
#   python escape-engine/experiments/reason_map.py <level> <name> <file under runs/>[,<file>...] [skipped=<file>] [window=a0,a1,b0,b1]
# Files are read in order; a file is recognised by its settings line:
#   tmax=1000 with derivatives      the map (first verdicts)
#   tmax=10000 with derivatives     reruns of undecided starts (rerun_long.jl, island_zoom.jl)
#   derivatives=false               free runs of uncertain starts (island_free.jl): an untrusted body only
# skipped=<file>: "a b" per line at <level>, island-interior points not computed (island_zoom.jl skip).
# window: in <level> coordinates (default: the whole disk, -2^L .. 2^L).
# -> output/escape-engine/reasons/<name>.npz   arrays over the window, row = b - b0, column = a - a0:
#      code (uint8, table below), body (trusted escaping body, 0 if none), P (spacing x sideways stretch, at escape),
#      t (time the run ended: escape, stop at the stretch limit, or end time), body_free (untrusted, 0 if none),
#      and a0, b0, level
#    output/escape-engine/reasons/<name>.png   the codes drawn in the colours of the table (v up), and <name>.txt (counts)
# Codes: 0 outside / no data; 1 escaped, full colour (P <= 0.1); 2 escaped, faded (P > 0.1); 3 uncertain (stretch limit
# passed: chaotic, run stopped); 4 undecided at t = 1000, not rerun; 5 undecided at 1000, escaped by 1e4; 6 undecided at
# 1000, uncertain by 1e4; 7 stable (undecided at 1e4); 8 failed or error; 9 skipped island interior (taken as stable).
import sys, os, math, re
import numpy as np
from PIL import Image
from palette import REASON, REASON_NAMES

L, name, files = int(sys.argv[1]), sys.argv[2], sys.argv[3].split(",")
opts = dict(a.split("=", 1) for a in sys.argv[4:])
N = 2 ** L; h = math.sqrt(2) / N
a0, a1, b0, b1 = map(int, opts["window"].split(",")) if "window" in opts else (-N, N, -N, N)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
W, H = a1 - a0 + 1, b1 - b0 + 1
code = np.zeros((H, W), np.uint8); body = np.zeros((H, W), np.int8); body_free = np.zeros((H, W), np.int8)
P = np.full((H, W), np.nan, np.float32); T = np.full((H, W), np.nan, np.float32)
first = np.full((H, W), "", dtype="<U9")
FULL = 0.1
log = []
def say(s): print(s, flush=True); log.append(s)
for f in files:
    path = os.path.join(root, "runs", f)
    with open(path, encoding="utf8") as fh: head = fh.readline()
    tmax = float(re.search(r"tmax=([0-9.e+]+)", head).group(1)); free = "derivatives=false" in head
    kind = "free" if free else "map" if tmax <= 1000 else "rerun"
    n = 0
    for line in open(path, encoding="utf8"):
        if line[0] == "#": continue
        c = line.split()
        if len(c) < 21 or int(c[0]) > L: continue
        s = 2 ** (L - int(c[0])); a = int(c[1]) * s - a0; b = int(c[2]) * s - b0
        if not (0 <= a < W and 0 <= b < H): continue
        n += 1; o = c[3]
        if kind == "free":
            if o == "escaped": body_free[b, a] = int(c[4])
            continue
        T[b, a] = float(c[5])
        if kind == "map": first[b, a] = o
        if o == "escaped":
            body[b, a] = int(c[4]); sw = float(c[13]) if c[13] not in ("NaN", "nan") else math.inf
            P[b, a] = h * sw
            code[b, a] = 5 if kind == "rerun" else (1 if h * sw <= FULL else 2)
        elif o == "uncertain": code[b, a] = 6 if kind == "rerun" else 3
        elif o == "undecided": code[b, a] = 7 if kind == "rerun" else 4
        else: code[b, a] = 8
    say(f"{f}: {kind} (tmax {tmax:g}{', no derivatives' if free else ''}), {n} starts in the window")
if "skipped" in opts:
    d = np.loadtxt(os.path.join(root, "runs", opts["skipped"]), dtype=np.int64, ndmin=2)
    if d.size:
        a = d[:, 0] - a0; b = d[:, 1] - b0; ok = (a >= 0) & (a < W) & (b >= 0) & (b < H) & (code[b.clip(0, H - 1), a.clip(0, W - 1)] == 0)
        code[b[ok], a[ok]] = 9; say(f"skipped (island interior): {int(ok.sum())}")
MEANING = ["outside / no data", "escaped, full colour", "escaped, faded (P > 0.1)", "uncertain: chaotic, stopped at the stretch limit",
           "undecided at t = 1000, not rerun", "undecided at 1000, escaped by 1e4", "undecided at 1000, uncertain by 1e4",
           "stable: undecided at 1e4", "failed or error", "skipped island interior"]
tot = int((code > 0).sum())
say(f"{name}: level {L}, window a {a0}..{a1}, b {b0}..{b1}; {tot} lattice points with data")
for k in range(1, 10):
    n = int((code == k).sum())
    if n: say(f"  {k} {MEANING[k]:<50s} {n:9d}  {100 * n / tot:6.2f}%")
nf = int(((code == 3) | (code == 6)).sum()); nb = int(((body_free > 0) & ((code == 3) | (code == 6))).sum())
if nb: say(f"  chaotic points with an untrusted body from a free run: {nb} of {nf}")
out = os.path.join(root, "reasons"); os.makedirs(out, exist_ok=True)
np.savez_compressed(os.path.join(out, name + ".npz"), code=code, body=body, P=P, t=T, body_free=body_free, a0=a0, b0=b0, level=L)
img = REASON[code][::-1]; s = max(1, 1024 // max(W, H))
Image.fromarray(np.repeat(np.repeat(img, s, 0), s, 1)).save(os.path.join(out, name + ".png"))
say("picture colours: " + REASON_NAMES)
open(os.path.join(out, name + ".txt"), "w", encoding="utf8").write("\n".join(log) + "\n")
