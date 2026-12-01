# Scores settings_compare.jl at masses with no earlier high-precision truth: outcomes and steps per setting, and
# how many decided bodies differ from the tightest tolerance (1e-14).
#   python escape-engine/experiments/settings_score.py <tag, e.g. -1-2-4>  -> printed and experiments/settings_compare<tag>.txt
import sys, glob, os, collections
tag = sys.argv[1]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
def load(p):
    r = {}
    for line in open(p, encoding="utf8"):
        if line.startswith("#"): continue
        c = line.split()
        if len(c) >= 21: r[(c[0], c[1], c[2])] = (c[3], int(c[4]), int(c[7]))
    return r
runs = {os.path.basename(p)[:-4]: load(p) for p in glob.glob(os.path.join(root, "runs", "settings" + tag, "*.txt"))}
ref = runs["tol-1.0e-14"]; out = []
out.append(f"masses {tag[1:]} scaled to total 3; {len(ref)} level-6 starts; reference for 'different body' = tolerance 1e-14")
out.append(f"{'setting':14s} starts escaped uncertain undecided failed  both decide: same  DIFFERENT   steps (millions)")
for k in sorted(runs, key=lambda k: (k.split('-')[0], float(k.split('-', 1)[1]))):
    r = runs[k]; c = collections.Counter(v[0] for v in r.values())
    same = sum(1 for p, v in r.items() if v[0] == "escaped" and ref.get(p, ("",))[0] == "escaped" and v[1] == ref[p][1])
    diff = sum(1 for p, v in r.items() if v[0] == "escaped" and ref.get(p, ("",))[0] == "escaped" and v[1] != ref[p][1])
    out.append(f"{k:14s} {len(r):6d} {c['escaped']:7d} {c['uncertain']:9d} {c['undecided']:9d} {c['failed']:6d} {same:18d} {diff:10d} {sum(v[2] for v in r.values()) / 1e6:12.1f}")
print("\n".join(out)); open(os.path.join(root, "experiments", f"settings_compare{tag}.txt"), "w", encoding="utf8").write("\n".join(out) + "\n")
