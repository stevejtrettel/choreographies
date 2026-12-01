# Test K4: the kernel in double (with stretch) against the kernel in double-double at 1e-22 and 1e-25.
#   python slop/escape/kernel_k4.py
import glob, math, statistics as st
from collections import defaultdict

def load(pattern):
    R = {}
    for f in glob.glob(pattern):
        for l in open(f):
            p = l.split(); fl = float
            R[int(p[0])] = dict(outcome=p[1], body=int(p[2]), tEnd=fl(p[3]), tLeg=fl(p[4]), returns=int(p[5]), sec=fl(p[7]),
                                snaps=[list(map(fl, p[8 + 12 * j: 20 + 12 * j])) for j in range(5)])
    return R
D = load("output/escape/kernel-d2-0.txt"); A = load("output/escape/kernel-dd22-*.txt"); B = load("output/escape/kernel-dd25-*.txt")
N = len(D); assert len(A) == N and len(B) == N, (len(A), len(B))
T, E, U, EPS, SMAX, SSIDE, DU, DV = 0, 2, 3, 4, 6, 7, 10, 11
print(f"{N} starts.  CPU seconds per start: double with stretch {sum(r['sec'] for r in D.values())/N:.3f}, dd 1e-22 {sum(r['sec'] for r in A.values())/N:.2f}, dd 1e-25 {sum(r['sec'] for r in B.values())/N:.2f}")
for name, R in (("double", D), ("dd 1e-22", A), ("dd 1e-25", B)):
    c = defaultdict(int)
    for r in R.values(): c[r["outcome"]] += 1
    print(f"   {name:9s} {dict(c)}")

print("\nA. Is double-double settled?  (both levels escaped, same body, same start of the final leg, and E* at the margin-5 moment equal to 1e-6)")
def settled(i):
    a, b = A[i], B[i]
    if a["outcome"] != "escaped" or b["outcome"] != "escaped" or a["body"] != b["body"] or a["tLeg"] != b["tLeg"]: return None
    ea, eb = a["snaps"][1][E], b["snaps"][1][E]
    return a["body"] if abs(ea - eb) <= 1e-6 * abs(eb) else None
both = [i for i in A if A[i]["outcome"] == "escaped" and B[i]["outcome"] == "escaped"]
print(f"   both escaped: {len(both)}; same body: {sum(A[i]['body'] == B[i]['body'] for i in both)}; same body and leg: {sum(A[i]['body'] == B[i]['body'] and A[i]['tLeg'] == B[i]['tLeg'] for i in both)}; settled: {sum(settled(i) is not None for i in A)}")
print(f"   neither escaped by t = 1000: {sum(A[i]['outcome'] != 'escaped' and B[i]['outcome'] != 'escaped' for i in A)}; only one escaped: {sum((A[i]['outcome'] == 'escaped') != (B[i]['outcome'] == 'escaped') for i in A)}")

print("\nB. Double's answer against the settled double-double answer, by double's stretch when its margin passed 5")
bins = defaultdict(lambda: [0, 0, 0, 0])   # right (body and leg), right body other leg, wrong body, dd not settled
rows = []
for i, r in D.items():
    if r["outcome"] != "escaped": continue
    s = r["snaps"][1]; sm = s[SMAX]; b = 17 if not math.isfinite(sm) else min(17, max(1, math.floor(math.log10(sm))))
    t = settled(i)
    kind = 3 if t is None else 0 if (t == r["body"] and r["tLeg"] == A[i]["tLeg"]) else 1 if t == r["body"] else 2
    bins[b][kind] += 1
    g = math.hypot(s[DU], s[DV]); rows.append((sm, kind, abs(s[E]) / g if g > 0 else float("inf"), i))
print("   stretch            escaped   right   right body, other leg   WRONG body   dd not settled")
for b in sorted(bins):
    x = bins[b]; lab = f"[1e{b}, 1e{b+1})" if b < 17 else ">= 1e17 or inf"
    print(f"   {lab:16s} {sum(x):7d} {x[0]:7d} {x[1]:14d} {x[2]:17d} {x[3]:13d}")
bad = sorted((sm, i) for sm, kind, d0, i in rows if kind in (1, 2))
print(f"   smallest stretch at which double differs from settled double-double (body or leg): {bad[0][0]:.2e} (start {bad[0][1]})" if bad else "   no differences")
for G in (1e6, 1e8, 1e10, 1e11):
    sel = [k for sm, k, d0, i in rows if sm < G]
    print(f"   limit {G:.0e}: definite {len(sel)} of {N} ({100*len(sel)/N:.1f}%); right {sel.count(0)}, other leg {sel.count(1)}, wrong {sel.count(2)}, dd not settled {sel.count(3)}")
miss = sum(1 for i in D if D[i]["outcome"] != "escaped" and settled(i) is not None)
print(f"   double had no escape by t = 1000 where double-double is settled: {miss}")

print("\nC. Does the distance to the zero-energy line, |E*| / |gradient of E*|, say anything the stretch does not?")
print("   (disk units; double pins a start down to about 2e-13 to 4e-12, section 6.6)")
bins = defaultdict(lambda: [0, 0, 0])
for sm, kind, d0, i in rows:
    if kind == 3: continue
    b = -99 if d0 <= 0 else max(-18, min(0, math.floor(math.log10(d0)))) if math.isfinite(d0) else 1
    bins[b][0 if kind == 0 else 1] += 1
    if sm < 1e11: bins[b][2] += 1
print("   distance              settled starts   right   differs   (of which stretch < 1e11)")
for b in sorted(bins):
    x = bins[b]; print(f"   [1e{b}, 1e{b+1})  {x[0]+x[1]:14d} {x[0]:7d} {x[1]:9d} {x[2]:14d}")
close = [(d0, sm, kind, i) for sm, kind, d0, i in rows if sm < 1e8 and kind != 3]
if close:
    m = min(close); print(f"   among starts with stretch < 1e8: smallest distance to the zero-energy line {m[0]:.2e} (start {m[3]}, stretch {m[1]:.1e}, {'right' if m[2] == 0 else 'differs'})")
