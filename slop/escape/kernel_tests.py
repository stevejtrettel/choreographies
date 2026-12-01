# Tests K1-K3 of the kernel (docs/plans/escape-structures.md section 8).   python slop/escape/kernel_tests.py
import math, statistics as st
def load(path):
    R = {}
    for l in open(path):
        p = l.split(); f = lambda x: float(x)
        snaps = [list(map(f, p[8 + 12 * j: 20 + 12 * j])) for j in range(5)]
        R[int(p[0])] = dict(outcome=p[1], body=int(p[2]), tEnd=f(p[3]), tLeg=f(p[4]), returns=int(p[5]), steps=int(p[6]), sec=f(p[7]), snaps=snaps)
    return R
F = load("output/escape/kernel-f64-0.txt"); D = load("output/escape/kernel-d2-0.txt"); N = len(F)
print(f"{N} starts")
eq = lambda x, y: x == y or (isinstance(x, float) and math.isnan(x) and math.isnan(y))     # NaN (no leg) equals NaN
same = sum(all(eq(F[i][k], D[i][k]) for k in ("outcome", "body", "tEnd", "tLeg", "returns", "steps")) for i in F)
print(f"K1. plain double and double with stretch: outcome, body, end time, leg start, returns and step count identical on {same} of {N}")
# K2: against the far-out truth of the energy experiment (legs.txt: escaped legs, to t = 3000)
truth = {}
for l in open("output/escape/legs.txt"):
    p = l.split()
    if p[2] == "escaped": truth[int(p[0])] = (int(p[1]), float(p[3]), float(p[4]))
both = [i for i in D if D[i]["outcome"] == "escaped" and i in truth]
print(f"K2. kernel says escaped on {sum(D[i]['outcome']=='escaped' for i in D)} starts; the far-out run (to t = 3000) has an escape on {len(truth)}")
print(f"    both: {len(both)}; same body: {sum(D[i]['body'] == truth[i][0] for i in both)}; same body and same leg start: {sum(D[i]['body'] == truth[i][0] and abs(D[i]['tLeg'] - truth[i][1]) < 0.051 for i in both)}")
print(f"    kernel escaped but the far-out run has no escape: {sum(1 for i in D if D[i]['outcome']=='escaped' and i not in truth)}")
late = [i for i in truth if D[i]["outcome"] != "escaped"]
print(f"    far-out escape that the kernel did not reach by t = 1000: {len(late)} (of these, far-out leg started after t = 1000: {sum(truth[i][1] > 1000 for i in late)})")
for i in late:
    if truth[i][1] <= 1000:
        s = D[i]["snaps"][4]; print(f"      start {i}: leg started {truth[i][1]:.1f}, kernel ended '{D[i]['outcome']}' with open-leg margin {s[1]:.2f} at eps {s[4]:.3f}")
# K3: cost and decision times
print(f"K3. seconds per start (one thread): plain double {1000*sum(r['sec'] for r in F.values())/N:.1f} ms, with stretch {1000*sum(r['sec'] for r in D.values())/N:.1f} ms")
esc = [D[i] for i in D if D[i]["outcome"] == "escaped"]
d5 = sorted(r["snaps"][1][0] - r["tLeg"] for r in esc); d100 = sorted(r["snaps"][3][0] - r["tLeg"] for r in esc)
q = lambda v, x: v[min(len(v) - 1, int(x * len(v)))]
print(f"    time from the start of the final leg to the margin passing 5:   median {st.median(d5):.1f}  90% {q(d5,.9):.1f}  99% {q(d5,.99):.1f}  max {d5[-1]:.1f}")
print(f"    ... to the margin passing 100:                                   median {st.median(d100):.1f}  90% {q(d100,.9):.1f}  99% {q(d100,.99):.1f}  max {d100[-1]:.1f}")
old = {int(l.split()[0]): (int(l.split()[4]), float(l.split()[5])) for l in open("output/stretch/runs2.txt")}
cmp = [(r["snaps"][1][0], old[i][1]) for i, r in D.items() if r["outcome"] == "escaped" and old[i][0] >= 0]
print(f"    against the earlier snapshot test (both fired on {len(cmp)}): energy test (margin 5) decides earlier on {sum(a < b for a, b in cmp)}, later on {sum(a > b for a, b in cmp)}; median difference {st.median(a - b for a, b in cmp):.1f} time units")
print(f"    same body as the earlier snapshot test where both fired: {sum(D[i]['body'] == old[i][0] for i in D if D[i]['outcome']=='escaped' and old[i][0] >= 0)} of {len(cmp)}")
und = [r for r in D.values() if r["outcome"] != "escaped"]
print(f"    not escaped by t = 1000: {len(und)}; of these with an open hierarchical leg: {sum(not math.isnan(r['snaps'][4][0]) for r in und)}, with margin between -5 and 5: {sum(1 for r in und if not math.isnan(r['snaps'][4][0]) and abs(r['snaps'][4][1]) < 5)}")
