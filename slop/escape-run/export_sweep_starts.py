# One line per start of the returned island-A sweep (2:3:4, level 15), for the stable-story write-up (asked by the
# Mac agent through Steve, 2026-12-07): the main run, the 1e4 rerun, the 2e4 free run, the largest stretch, the host.
# Streams tile by tile; nothing recomputed.
#   python slop/escape-run/export_sweep_starts.py
# -> output/escape-engine/exports/island-A-2-3-4-sweep-15/starts.txt.gz and README.md
import os, json, gzip, math, collections
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
D = os.path.join(root, "runs", "masses-2-3-4", "sweep-15-andrew", "island-A-2-3-4-sweep-15"); F = os.path.join(D, "files")
out = os.path.join(root, "exports", "island-A-2-3-4-sweep-15"); os.makedirs(out, exist_ok=True)
cfg = json.load(open(os.path.join(D, "config.json")))
host = {}
for l in open(os.path.join(D, "results.jsonl")):
    r = json.loads(l); host[(r["tile"], r["a"])] = r["host"]
h = math.sqrt(2) / 2 ** 15
def to15(c): s = 2 ** (15 - int(c[0])); return int(c[1]) * s, int(c[2]) * s
def rows(path):
    if not os.path.exists(path): return {}
    return {to15(c): c for c in (l.split() for l in open(path) if not l.startswith("#")) if c}
BODY = {"1": "lightest", "2": "middle", "3": "heaviest", "0": "-"}     # bodies 1, 2, 3 have masses 2, 3, 4
VERD = {"escaped": "escaped", "uncertain": "chaotic", "undecided": "undecided", "failed": "failed"}
def g(x): return "-" if x in ("NaN", "nan") else x
cnt = collections.Counter()
with gzip.open(os.path.join(out, "starts.txt.gz"), "wt") as o:
    o.write("# a b u v | main: verdict body t largest_stretch | rerun to 1e4: verdict body t largest_stretch | free run to 2e4: verdict body t | tile host\n")
    for k, a0, a1, b0, b1 in cfg["plan"]:
        t1 = rows(os.path.join(F, f"tile-{k}.txt")); t4 = rows(os.path.join(F, f"tile-{k}-t1e4.txt")); tf = rows(os.path.join(F, f"tile-{k}-free.txt"))
        sk = {(int(c[0]), int(c[1])) for c in (l.split() for l in open(os.path.join(F, f"tile-{k}-skipped.txt")) if not l.startswith("#")) if c} if os.path.exists(os.path.join(F, f"tile-{k}-skipped.txt")) else set()
        for (a, b), c in sorted(t1.items()):
            m = f"{VERD[c[3]]} {BODY[c[4]] if c[3] == 'escaped' else '-'} {c[5]} {g(c[14])}"
            r = t4.get((a, b)); rr = f"{VERD[r[3]]} {BODY[r[4]] if r[3] == 'escaped' else '-'} {r[5]} {g(r[14])}" if r else "- - - -"
            f = tf.get((a, b)); ff = f"{VERD[f[3]]} {BODY[f[4]] if f[3] == 'escaped' else '-'} {f[5]}" if f else "- - -"
            o.write(f"{a} {b} {a * h:.10f} {b * h:.10f} | {m} | {rr} | {ff} | {k} {host[(k, a)]}\n")
            cnt["computed"] += 1; cnt["main " + VERD[c[3]]] += 1; cnt["rerun"] += bool(r); cnt["free"] += bool(f)
        for a, b in sorted(sk):
            o.write(f"{a} {b} {a * h:.10f} {b * h:.10f} | skipped - - - | - - - - | - - - | {k} -\n"); cnt["skipped"] += 1
print(dict(cnt))
