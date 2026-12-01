# Two-direction stretch (runs2.txt) against the ladder experiment (ladder-*.txt).   python slop/stretch/analyze2.py
import glob, math, statistics as st
from collections import defaultdict
L = {}
for f in glob.glob("output/stretch/ladder-[0-9]*.txt"):
    for l in open(f):
        p = l.split(); L[int(p[0])] = dict(bodyP=int(p[5]), gP=float(p[7]), bodyD=int(p[10]), bodyD2=int(p[12]), tD=float(p[11]), max23=float(p[18]), tc=list(map(float, p[19:31])))
R = {}
for l in open("output/stretch/runs2.txt"):
    p = l.split(); R[int(p[0])] = dict(body=int(p[4]), t=float(p[5]), smax=float(p[6]), smin=float(p[7]), th=float(p[8]), gseg=float(p[9]), sc=list(map(float, p[17:29])))
N = len(R); lg = math.log10
TH = [10.0 ** -k for k in range(12, 0, -1)]
truth = lambda i: L[i]["bodyD"] if (L[i]["bodyD"] >= 0 and L[i]["bodyD"] == L[i]["bodyD2"] and L[i]["max23"] < 1e-6) else None
det = [i for i in R if R[i]["body"] >= 0]
A = {int(l.split()[0]): l.split() for l in open("output/stretch/runs.txt")}
print(f"{N} starts; escape test fired in {len(det)}; same body and detection time as the one-direction run (runs.txt) in {sum(int(A[i][3]) == R[i]['body'] and (R[i]['body'] < 0 or float(A[i][4]) == R[i]['t']) for i in R)} of {N}")
d = sorted((abs(R[i]["gseg"] / float(A[i][5]) - 1), float(A[i][5])) for i in det)
print(f"1. along-segment stretch, two-direction run against one-direction run: relative difference below 1e-6 in {sum(x < 1e-6 for x, _ in d)} of {len(d)}; the others all have stretch above {min(g for x, g in d if x >= 1e-6):.1e}")
print("   (the one-direction run started from a finite-difference derivative, the two-direction run from an exact one)")
r = sorted(lg(R[i]["smax"] / R[i]["gseg"]) for i in det if math.isfinite(R[i]["smax"]) and R[i]["gseg"] > 0)
print(f"2. largest stretch / along-segment stretch (log10): min {r[0]:.2f}  median {st.median(r):.2f}  95% {r[int(.95*len(r))]:.2f}  99% {r[int(.99*len(r))]:.2f}  max {r[-1]:.2f}")
a = sorted(lg(R[i]["smax"] / max(R[i]["smin"], 1e-300)) for i in det if R[i]["smax"] < 1e11)
print(f"   largest / smallest stretch, for starts with largest < 1e11 (log10): 5% {a[int(.05*len(a))]:.2f}  median {st.median(a):.2f}  95% {a[int(.95*len(a))]:.2f}")
print("3. double's error / largest stretch at the first time the error passes each level (settled starts)")
for q, th in enumerate(TH):
    v = sorted(lg(th / R[i]["sc"][q]) for i in R if R[i]["sc"][q] > 0 and truth(i) is not None and L[i]["tc"][q] <= L[i]["tD"])
    if len(v) > 20 and q % 2 == 0: print(f"   error {th:.0e}: n={len(v):4d}  log10(error/stretch): 5% {v[int(.05*len(v))]:6.2f}  median {st.median(v):6.2f}  95% {v[int(.95*len(v))]:6.2f}  max {v[-1]:6.2f}")
print("4. double's answer against the settled double-double answer, by largest stretch at detection")
bins = defaultdict(lambda: [0, 0, 0])
for i in det:
    b = 16 if not math.isfinite(R[i]["smax"]) else min(16, max(1, math.floor(lg(R[i]["smax"])))); T = truth(i)
    bins[b][2 if T is None else 0 if T == R[i]["body"] else 1] += 1
for b in sorted(bins):
    x = bins[b]; print(f"   [1e{b}, 1e{b+1}){'+' if b == 16 else ' '}: fired {sum(x):4d}  right {x[0]:4d}  WRONG {x[1]:3d}  not settled {x[2]:4d}")
w = sorted(R[i]["smax"] for i in det if truth(i) is not None and truth(i) != R[i]["body"])
print(f"   smallest largest-stretch with a wrong answer: {w[0]:.2e}")
for G in (1e6, 1e8, 1e10, 1e11): print(f"   definite at limit {G:.0e} on the largest stretch: {sum(1 for i in det if R[i]['smax'] < G)} of {N}")
