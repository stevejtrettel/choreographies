# Compare a JS and a Julia result file of the language bench.
#   python slop/langbench/compare.py <js file> <jl file>
# Columns: id code t tDiv bodyP stepsP stepsQ evals ms out[12]
import sys, statistics as st

def load(p):
    return {int(l.split()[0]): l.split() for l in open(p)}

a, b = load(sys.argv[1]), load(sys.argv[2])
assert a.keys() == b.keys()
n = len(a)
names = ["mass 1", "mass 2", "mass 3", "diverged", "disagree", "failed", "no escape"]
same_code = sum(a[k][1] == b[k][1] for k in a)
same_all = sum([float(x) for x in a[k][1:8]] == [float(x) for x in b[k][1:8]] for k in a)
bit = sum([float(x) for x in a[k][9:]] == [float(x) for x in b[k][9:]] for k in a)
print(f"starts {n}")
print(f"same verdict code            {same_code}/{n}")
print(f"same code, t, tDiv, steps, evaluations  {same_all}/{n}")
print(f"final state identical in every bit      {bit}/{n}")
for k in sorted(a):
    if a[k][1] != b[k][1]:
        print(f"  start {k}: js {names[int(a[k][1])]} at t={float(a[k][2]):.2f}, jl {names[int(b[k][1])]} at t={float(b[k][2]):.2f}")
ta, tb = sum(float(a[k][8]) for k in a) / 1000, sum(float(b[k][8]) for k in b) / 1000
ea, eb = sum(int(a[k][7]) for k in a), sum(int(b[k][7]) for k in b)
print(f"total seconds: js {ta:.2f}, jl {tb:.2f}, ratio js/jl {ta / tb:.2f}")
print(f"force evaluations: js {ea}, jl {eb}")
print(f"microseconds per evaluation: js {1e6 * ta / ea:.3f}, jl {1e6 * tb / eb:.3f}")
print("by js verdict: count, seconds js, seconds jl, ratio")
for c in range(7):
    ks = [k for k in a if int(a[k][1]) == c]
    if ks:
        sa, sb = sum(float(a[k][8]) for k in ks) / 1000, sum(float(b[k][8]) for k in ks) / 1000
        print(f"  {names[c]:10s} {len(ks):4d}  {sa:8.2f}  {sb:8.2f}  {sa / sb:5.2f}")
r = sorted(float(a[k][8]) / float(b[k][8]) for k in a)
print(f"per-start ratio js/jl: min {r[0]:.2f}, median {st.median(r):.2f}, max {r[-1]:.2f}")
