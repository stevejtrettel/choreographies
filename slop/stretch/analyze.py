# Analysis of the stretch experiment (slop/stretch/run.jl).   python slop/stretch/analyze.py
import math, statistics as st
from collections import defaultdict

rows = []
for l in open("output/stretch/runs.txt"):
    p = l.split()
    r = dict(i=int(p[0]), s=float(p[1]), fail=int(p[2]), body=int(p[3]), tDet=float(p[4]), gDet=float(p[5]), E=float(p[6]), dE=float(p[7]), snap=[])
    for f in range(4):
        b = p[8 + 14 * f: 8 + 14 * (f + 1)]
        r["snap"].append(dict(have=int(b[0]), g=float(b[1]), q=list(map(float, b[2:8])), dq=list(map(float, b[8:14]))))
    rows.append(r)
N = len(rows); h = rows[1]["s"] - rows[0]["s"]
TIMES = (10, 20, 40, 80)
def size(q): return max(math.hypot(q[2*a] - q[2*b], q[2*a+1] - q[2*b+1]) for a, b in ((0, 1), (0, 2), (1, 2)))
def dec(x): return max(-6, min(3, math.floor(math.log10(x)))) if x > 0 else -6

print(f"{N} starts, spacing h = {h:.3e} (the 1024 grid's spacing is {2*math.sqrt(2)/1024:.3e})")
print(f"failed runs: {sum(r['fail'] for r in rows)};  escape test fired: {sum(r['body'] >= 0 for r in rows)};  none by t = 1000: {sum(r['body'] < 0 and not r['fail'] for r in rows)}")

print("\n1. Does the stretch predict the neighbour? States at fixed times, no escape test.")
print("   x = spacing * stretch (predicted relative change of the configuration between the two starts)")
print("   miss = |actual neighbour - (this start + spacing * derivative)| / size")
for f, T in enumerate(TIMES):
    bins = defaultdict(list)
    for K in (1, 2, 4, 8, 16):
        H = K * h
        for i in range(0, N - K):
            a, b = rows[i]["snap"][f], rows[i + K]["snap"][f]
            if not (a["have"] and b["have"]): continue
            x = H * max(a["g"], b["g"])
            miss = max(abs(b["q"][k] - a["q"][k] - H * a["dq"][k]) for k in range(6)) / size(a["q"])
            bins[dec(x)].append(miss)
    print(f"   t = {T}:")
    for d in sorted(bins):
        v = sorted(bins[d])
        print(f"     x in [1e{d}, 1e{d+1}): pairs {len(v):5d}   miss median {st.median(v):.1e}  90% {v[int(.9*len(v))]:.1e}  max {v[-1]:.1e}")

print("\n2. Outcome labels of neighbours (snapshot escape test, old design, no margin) against the stretch at detection")
print("   x = spacing * larger stretch at detection of the two")
for K in (1, 4, 16):
    H = K * h; bins = defaultdict(lambda: [0, 0]); one = 0; none = 0; tot = 0
    for i in range(0, N - K):
        a, b = rows[i], rows[i + K]; tot += 1
        if a["body"] < 0 and b["body"] < 0: none += 1; continue
        if a["body"] < 0 or b["body"] < 0: one += 1; continue
        bins[dec(H * max(a["gDet"], b["gDet"]))][0 if a["body"] == b["body"] else 1] += 1
    print(f"   spacing {H:.2e} ({K} h): {tot} pairs; neither escaped {none}; only one escaped {one}")
    for d in sorted(bins):
        s_, d_ = bins[d]; lab = "< 1e-5" if d == -6 else f"[1e{d}, 1e{d+1})" if d < 3 else ">= 1e3"
        print(f"     x {lab:14s} pairs {s_+d_:5d}   same body {s_:5d}   different {d_:4d}   ({100*s_/(s_+d_):5.1f}% same)")

print("\n3. Same question with the decision variable: outer energy E of the escaping body and dE/ds at detection.")
print("   'predicted same' = for both starts, spacing * |dE/ds| < |E| / 2")
for K in (1, 4, 16):
    H = K * h; ps = [0, 0]; pn = [0, 0]
    for i in range(0, N - K):
        a, b = rows[i], rows[i + K]
        if a["body"] < 0 or b["body"] < 0: continue
        pred = H * abs(a["dE"]) < abs(a["E"]) / 2 and H * abs(b["dE"]) < abs(b["E"]) / 2
        (ps if pred else pn)[0 if a["body"] == b["body"] else 1] += 1
    print(f"   spacing {K} h: predicted same {sum(ps):5d} pairs -> same {ps[0]}, different {ps[1]};   not predicted {sum(pn):5d} pairs -> same {pn[0]}, different {pn[1]}")

print("\n4. Stretch at detection, over the starts whose escape test fired")
g = sorted(r["gDet"] for r in rows if r["body"] >= 0)
for th in (1e2, 1e3, 1e4, 1e6, 1e8, 1e10, 1e12):
    print(f"   stretch < {th:.0e}: {sum(x < th for x in g):5d} of {len(g)}  ({100*sum(x < th for x in g)/N:.1f}% of all starts)")

print("\n5. How much of the segment is 'resolved' as the spacing changes (pair counted if both escaped and spacing * stretch < 0.1)")
for K in (16, 8, 4, 2, 1):
    H = K * h; ok = 0; tot = 0
    for i in range(0, N - K, K):
        a, b = rows[i], rows[i + K]; tot += 1
        if a["body"] >= 0 and b["body"] >= 0 and H * max(a["gDet"], b["gDet"]) < 0.1: ok += 1
    print(f"   spacing {H:.2e}: {ok} of {tot} intervals ({100*ok/tot:.1f}% of the segment)")
