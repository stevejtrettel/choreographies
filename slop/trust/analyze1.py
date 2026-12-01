# Analysis of trust experiment 1 (slop/trust/exp1.jl).
#   python slop/trust/analyze1.py <tag> [qdtag]
import sys, json, glob, statistics as st
from collections import defaultdict

tag = sys.argv[1]
ev = {}
for f in glob.glob(f"output/trust1/{tag}-events-*.jsonl"):
    for l in open(f):
        r = json.loads(l); ev[r["id"]] = r
ser = defaultdict(list)   # id -> rows (unit, leP, leQ, ld, ldref, lg, leB)
for f in glob.glob(f"output/trust1/{tag}-series-*.txt"):
    for l in open(f):
        p = l.split(); ser[int(p[0])].append((int(p[1]),) + tuple(float(x) for x in p[2:]))
n = len(ev)
DOWN = [10.0 ** -k for k in range(12, 1, -1)]   # thresholds of xeP, xeQ, xd, xdref
UP = [10.0 ** k for k in range(1, 17)]
def cross(r, key, th, table=DOWN):
    t = r[key][table.index(th)]
    return t if t >= 0 else float("inf")
def pct(v, q): v = sorted(v); return v[min(len(v) - 1, int(q * len(v)))]

print(f"== {tag}: {n} starts ==")
stops = defaultdict(int)
for r in ev.values(): stops[r["stop"]] += 1
print("reference stopped by:", dict(stops))
print(f"seconds per start: median {st.median(r['sec'] for r in ev.values()):.1f}, max {max(r['sec'] for r in ev.values()):.1f}, total {sum(r['sec'] for r in ev.values()):.0f}")

# --- truth -------------------------------------------------------------------------------------------
def truth(r, lim):
    B, C = r["B"], r["C"]
    return int(B[2]) if (B[2] >= 0 and C[2] == B[2] and 0 <= r["drefSettle"] < lim) else None
for lim in (1e-3, 1e-6, 1e-9):
    print(f"truth known (both reference runs settle the same body, reference pair difference < {lim:g} at settle): {sum(truth(r, lim) is not None for r in ev.values())}")
refdis = sum(1 for r in ev.values() if r["B"][2] >= 0 and r["C"][2] >= 0 and r["B"][2] != r["C"][2])
print(f"reference runs settle different bodies: {refdis}")
ret = sum(1 for r in ev.values() if r["B"][5] > 0)
print(f"reference runs in which a detected escape came back before settling: {ret}")
LIM = 1e-6
T = {i: truth(r, LIM) for i, r in ev.items()}

# --- A. does the pair difference bound the true error? -------------------------------------------------
# Per (start, time unit): only where the reference is at least 100x better than the error it measures,
# the error is above the noise floor and below saturation.
dq, dp, eg = [], [], []
under = defaultdict(int)
for i, rows in ser.items():
    for (u, leP, leQ, ld, ldref, lg, leB) in rows:
        if ld <= -98 or leQ <= -98 or leP <= -98: continue
        if ldref > leQ - 2: continue
        if -12.5 < leQ < -3:
            dq.append(ld - leQ)
            if ld < leQ: under[i] += 1
        if -12.5 < leP < -3:
            dp.append(ld - leP); eg.append(leP - lg)
print("\nA. pair difference d = |P - Q| against the true errors (log10 ratios, per start and time unit)")
for name, v in (("d / eQ (error of the tighter run)", dq), ("d / eP (error of the looser run)", dp)):
    print(f"   {name}: n={len(v)}  min {min(v):.2f}  1% {pct(v, .01):.2f}  median {st.median(v):.2f}  99% {pct(v, .99):.2f}  max {max(v):.2f}")
print(f"   time units where d < eQ (difference under-states the tighter run's error): {sum(under.values())} of {len(dq)}, in {len(under)} starts")
print("\nB. tangent growth g against the true error of P (log10 of eP / g)")
print(f"   n={len(eg)}  min {min(eg):.2f}  1% {pct(eg, .01):.2f}  10% {pct(eg, .1):.2f}  median {st.median(eg):.2f}  90% {pct(eg, .9):.2f}  99% {pct(eg, .99):.2f}  max {max(eg):.2f}")

# --- C. rules, scored against truth --------------------------------------------------------------------
def score(name, verdicts):
    tr = {i: v for i, v in verdicts.items() if v is not None}
    right = sum(1 for i, v in tr.items() if T[i] is not None and T[i] == v)
    wrong = [i for i, v in tr.items() if T[i] is not None and T[i] != v]
    unk = sum(1 for i in tr if T[i] is None)
    missed = sum(1 for i in ev if i not in tr and T[i] is not None)
    print(f"   {name:46s} trusted {len(tr):3d}: right {right:3d}, WRONG {len(wrong):2d}, truth unknown {unk:3d} | not trusted but truth known {missed:3d}" + (f"   wrong ids {wrong}" if wrong else ""))

print(f"\nC. rules scored against truth (truth known for {sum(v is not None for v in T.values())} of {n})")
print("   baseline as coded:")
score("two runs, d <= 1e-3 (baseCode)", {i: (r["baseCode"] if r["baseCode"] in (0, 1, 2) else None) for i, r in ev.items()})
print("   two runs, both first detections agree and happen before d crosses the threshold:")
for th in (1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-8):
    v = {}
    for i, r in ev.items():
        P, Q = r["P"], r["Q"]
        ok = P[0] >= 0 and Q[0] >= 0 and P[0] == Q[0] and max(P[1], Q[1]) < cross(r, "xd", th)
        v[i] = int(P[0]) if ok else None
    score(f"d threshold {th:g}", v)
print("   one run (P) with its tangent: first detection happens before growth g crosses G:")
for G in (1e4, 1e6, 1e8, 1e9, 1e10, 1e11, 1e12):
    v = {}
    for i, r in ev.items():
        P = r["P"]
        ok = P[0] >= 0 and P[1] < cross(r, "xg", G, UP)
        v[i] = int(P[0]) if ok else None
    score(f"growth threshold {G:g}", v)
print("   no rule at all (first detection of a single run):")
score("P alone (1e-13)", {i: (int(r["P"][0]) if r["P"][0] >= 0 else None) for i, r in ev.items()})
score("Q alone (1e-14)", {i: (int(r["Q"][0]) if r["Q"][0] >= 0 else None) for i, r in ev.items()})

# --- D. when the double runs' first detection is right or wrong, by the true error at that moment ------
print("\nD. P's first detection against truth, by P's true error just before the detection")
buckets = defaultdict(lambda: [0, 0])
for i, r in ev.items():
    P = r["P"]
    if P[0] < 0 or T[i] is None: continue
    e = max((row[1] for row in ser[i] if row[0] <= P[1] + 1 and row[1] > -98), default=-99)
    b = min(0, max(-13, int(e // 1)))
    buckets[b][0 if int(P[0]) == T[i] else 1] += 1
for b in sorted(buckets): print(f"   eP in [1e{b}, 1e{b+1}): right {buckets[b][0]:3d}, wrong {buckets[b][1]:3d}")

# --- E. the reference's own error (64-digit subsample) -------------------------------------------------
if len(sys.argv) > 2:
    qtag = sys.argv[2]; rat = []; nst = set()
    for f in glob.glob(f"output/trust1/{qtag}-series-*.txt"):
        for l in open(f):
            p = l.split(); ldref, leB = float(p[5]), float(p[7])
            if leB <= -98 or ldref <= -98 or not (-26 < leB < -3): continue
            rat.append(ldref - leB); nst.add(p[0])
    qev = [json.loads(l) for f in glob.glob(f"output/trust1/{qtag}-events-*.jsonl") for l in open(f)]
    print(f"\nE. reference pair difference dref = |B - C| against B's true error eB = |B - 64-digit run| ({len(qev)} starts, {len(nst)} with data)")
    print(f"   log10(dref / eB): n={len(rat)}  min {min(rat):.2f}  1% {pct(rat, .01):.2f}  median {st.median(rat):.2f}  99% {pct(rat, .99):.2f}  max {max(rat):.2f}")
    same = sum(1 for r in qev if ev[r["id"]]["B"] == r["B"] and ev[r["id"]]["stop"] == r["stop"])
    print(f"   same reference outcome as in the main run: {same} of {len(qev)}")
