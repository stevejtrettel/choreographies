# Score the island candidates of a map after the rerun test: per cluster, what its sampled core starts did by t = 1e4.
#   python escape-engine/experiments/island_score.py <reason name>
# Reads output/escape-engine/experiments/island_candidates-<name>.csv and -cores.txt, and runs/islands/cores-<name>-t1e4.txt.
# An island keeps most of its core undecided (stable); a slow region escapes or turns chaotic.
import sys, os, csv
from collections import Counter
name = sys.argv[1]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
E = os.path.join(root, "experiments")
rows = list(csv.DictReader(open(os.path.join(E, f"island_candidates-{name}.csv"), encoding="utf8")))
def reduce(L, a, b):
    while L > 0 and a % 2 == 0 and b % 2 == 0: L -= 1; a //= 2; b //= 2
    return (L, a, b)
res = {}
for line in open(os.path.join(root, "runs", "islands", f"cores-{name}-t1e4.txt"), encoding="utf8"):
    if line[0] == "#": continue
    c = line.split()
    if len(c) >= 21: res[(int(c[0]), int(c[1]), int(c[2]))] = (c[3], float(c[14]))
by = {}
for line in open(os.path.join(E, f"island_candidates-{name}-cores.txt"), encoding="utf8"):
    k, L, a, b = map(int, line.split()); by.setdefault(k, []).append(res.get(reduce(L, a, b)))
out = [f"{name}: rerun of sampled core starts to t = 1e4"]
out.append("  #  core  size   u        v        collinear  sampled  stable  escaped  chaotic   verdict")
for k in sorted(by):
    r = rows[k - 1]; got = [x for x in by[k] if x]; c = Counter(x[0] for x in got); n = len(got)
    st = c["undecided"] / max(1, n)
    verdict = "ISLAND" if st >= 0.8 else "mixed" if st >= 0.3 else "slow, not stable"
    out.append(f"  {k:2d} {int(r['core']):5d} {int(r['size']):5d}  {float(r['u']):+.4f}  {float(r['v']):+.4f}  {'yes' if r['collinear'] == '1' else '   '}       "
               f"{n:5d}   {100 * st:5.1f}%  {100 * c['escaped'] / max(1, n):5.1f}%  {100 * c['uncertain'] / max(1, n):5.1f}%   {verdict}")
print("\n".join(out))
open(os.path.join(E, f"island_score-{name}.txt"), "w", encoding="utf8").write("\n".join(out) + "\n")
