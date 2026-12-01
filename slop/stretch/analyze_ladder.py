# Analysis of the ladder experiment (slop/stretch/ladder.jl).   python slop/stretch/analyze_ladder.py
import glob, math, statistics as st
from collections import defaultdict

R = []
for f in glob.glob("output/stretch/ladder-[0-9]*.txt"):
    for l in open(f):
        p = l.split()
        R.append(dict(i=int(p[0]), s=float(p[1]), stop=p[2], tEnd=float(p[3]), failP=int(p[4]), bodyP=int(p[5]), tP=float(p[6]), gP=float(p[7]),
                      E=float(p[8]), dE=float(p[9]), bodyD=int(p[10]), tD=float(p[11]), bodyD2=int(p[12]), tD2=float(p[13]),
                      g12P=float(p[14]), g23P=float(p[15]), g12D=float(p[16]), g23D=float(p[17]), max23=float(p[18]),
                      tc=list(map(float, p[19:31])), gc=list(map(float, p[31:43])), sec=float(p[43])))
R.sort(key=lambda r: r["i"]); N = len(R)
TH = [10.0 ** -k for k in range(12, 0, -1)]
lg = lambda x: math.log10(x) if x > 0 else -99.0
print(f"{N} starts.  CPU seconds: total {sum(r['sec'] for r in R):.0f}, median {st.median(r['sec'] for r in R):.2f}, max {max(r['sec'] for r in R):.1f}")
c = defaultdict(int)
for r in R: c[r["stop"]] += 1
print("stopped by:", dict(c))

print("\nA. Is the double-double level itself settled? (D = 1e-22, D2 = 1e-25)")
both = [r for r in R if r["bodyD"] >= 0 and r["bodyD2"] >= 0]
print(f"   both fired the escape test: {len(both)};  same body: {sum(r['bodyD'] == r['bodyD2'] for r in both)};  same body and same detection time: {sum(r['bodyD'] == r['bodyD2'] and abs(r['tD'] - r['tD2']) < 1e-6 for r in both)}")
for lim in (1e-3, 1e-6, 1e-9, 1e-12):
    print(f"   ... and largest gap D-D2 up to D's detection below {lim:g}: {sum(1 for r in both if r['bodyD'] == r['bodyD2'] and r['max23'] < lim)}")
dis = [r for r in both if r["bodyD"] != r["bodyD2"]]
for r in dis: print(f"   D and D2 differ: start {r['i']}  D body {r['bodyD']+1} at {r['tD']:.2f}, D2 body {r['bodyD2']+1} at {r['tD2']:.2f}, max gap {r['max23']:.1e}")
LIM = 1e-6
def truth(r): return r["bodyD"] if (r["bodyD"] >= 0 and r["bodyD"] == r["bodyD2"] and r["max23"] < LIM) else None
known = sum(truth(r) is not None for r in R)
print(f"   'settled' below = same body in D and D2 with their gap < {LIM:g} throughout: {known} of {N} starts")

print("\nB. Double's error against its stretch: at the first time the gap P-D exceeds each level, error / stretch")
for q, th in enumerate(TH):
    v = sorted(lg(th / r["gc"][q]) for r in R if r["tc"][q] >= 0 and r["gc"][q] > 0 and truth(r) is not None and r["tc"][q] <= r["tD"])
    if len(v) > 20: print(f"   gap {th:.0e}: n={len(v):4d}  log10(error/stretch): min {v[0]:6.2f}  5% {v[int(.05*len(v))]:6.2f}  median {st.median(v):6.2f}  95% {v[int(.95*len(v))]:6.2f}  max {v[-1]:6.2f}")

print("\nC. Double's answer against the settled double-double answer, by double's stretch at its detection")
print("   (double 'fired' = its snapshot escape test fired; right = same body as D)")
bins = defaultdict(lambda: [0, 0, 0, 0])   # right, wrong, D unsettled, right but detection time differs
for r in R:
    if r["bodyP"] < 0: continue
    d = min(16, max(1, math.floor(lg(r["gP"])))); T = truth(r)
    if T is None: bins[d][2] += 1
    elif T == r["bodyP"]:
        bins[d][0] += 1
        if abs(r["tP"] - r["tD"]) > 1e-6: bins[d][3] += 1
    else: bins[d][1] += 1
print("   stretch            fired  right  WRONG  D not settled   (right but different detection time)")
for d in sorted(bins):
    b = bins[d]; lab = f"[1e{d}, 1e{d+1})" if d < 16 else ">= 1e16"
    print(f"   {lab:16s} {sum(b[:3]):6d} {b[0]:6d} {b[1]:6d} {b[2]:8d}            {b[3]}")
wrong = sorted((r["gP"], r["i"], r["g12P"]) for r in R if r["bodyP"] >= 0 and truth(r) is not None and truth(r) != r["bodyP"])
if wrong: print(f"   smallest stretch with a wrong answer: {wrong[0][0]:.2e} (start {wrong[0][1]}, gap P-D at that moment {wrong[0][2]:.1e})")
print("   same table by the true error of double at its detection (gap P-D):")
bins = defaultdict(lambda: [0, 0, 0])
for r in R:
    if r["bodyP"] < 0 or r["g12P"] < 0: continue
    d = min(1, max(-13, math.floor(lg(r["g12P"])))); T = truth(r)
    bins[d][2 if T is None else 0 if T == r["bodyP"] else 1] += 1
for d in sorted(bins):
    b = bins[d]; print(f"   error [1e{d}, 1e{d+1}): fired {sum(b):5d}  right {b[0]:5d}  WRONG {b[1]:4d}  D not settled {b[2]:4d}")

print("\nD. What double misses: starts settled by double-double, by whether double fired, and D's detection time")
miss = [r for r in R if truth(r) is not None and r["bodyP"] < 0]
print(f"   settled by D: {known};  double fired the same body: {sum(1 for r in R if truth(r) is not None and r['bodyP'] == truth(r))};  double fired another body: {sum(1 for r in R if truth(r) is not None and r['bodyP'] >= 0 and r['bodyP'] != truth(r))};  double had not fired when D did: {len(miss)}")
