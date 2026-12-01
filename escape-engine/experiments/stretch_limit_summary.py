# Summary of stretch_limit.jl: where does double stop agreeing with double-double, by double's largest stretch?
#   python escape-engine/experiments/stretch_limit_summary.py [tag, e.g. -1-1-2]
#   reads output/escape-engine/experiments/stretch_limit<tag>.txt -> prints and writes stretch_limit-summary<tag>.txt
import sys, os, math
tag = sys.argv[1] if len(sys.argv) > 1 else ""
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine", "experiments")
rows = []
for line in open(os.path.join(d, f"stretch_limit{tag}.txt"), encoding="utf8"):
    if line.startswith("#"): continue
    p = [x.split() for x in line.split("|")]
    if len(p) != 3 or len(p[1]) < 8 or len(p[2]) < 5: continue
    rows.append(dict(ds=p[1][0], db=int(p[1][1]), dt=float(p[1][2]), big=float(p[1][6]), qs=p[2][0], qb=int(p[2][1]), qt=float(p[2][2]),
                     dsec=float(p[1][7]), qsec=float(p[2][4])))
out = []
say = lambda s="": (print(s), out.append(s))
say(f"{len(rows)} starts. seconds in total: double with derivatives {sum(r['dsec'] for r in rows):.1f}, double-double {sum(r['qsec'] for r in rows):.1f}")
D = lambda r: r["ds"] == "stopped" and r["db"] > 0
Q = lambda r: r["qs"] == "stopped" and r["qb"] > 0
both = [r for r in rows if D(r) and Q(r)]
say(f"called by both: {len(both)}; double only: {sum(1 for r in rows if D(r) and not Q(r))}; double-double only: {sum(1 for r in rows if Q(r) and not D(r))}; neither: {sum(1 for r in rows if not D(r) and not Q(r))}")
say(); say("Among starts called by both, by double's largest stretch during the run:")
say("largest stretch          starts   same body   different body   |call times differ by > 1|")
edges = [0, 1e2, 1e4, 1e6, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e16, 1e20, math.inf]
for lo, hi in zip(edges, edges[1:]):
    b = [r for r in both if lo <= r["big"] < hi or (hi == math.inf and not r["big"] < hi and lo <= r["big"])]
    say(f"{lo:8.0e} to {hi:8.0e} {len(b):8d} {sum(1 for r in b if r['db'] == r['qb']):11d} {sum(1 for r in b if r['db'] != r['qb']):16d} {sum(1 for r in b if abs(r['dt'] - r['qt']) > 1):18d}")
diff = [r["big"] for r in both if r["db"] != r["qb"]]
tdiff = [r["big"] for r in both if r["db"] == r["qb"] and abs(r["dt"] - r["qt"]) > 1]
one = [r["big"] for r in rows if D(r) != Q(r)]
say(); say(f"smallest largest-stretch among starts where the bodies differ: {min(diff):.3e}" if diff else "no start where the bodies differ")
say(f"smallest largest-stretch among starts with the same body but call times more than 1 apart: {min(tdiff):.3e}" if tdiff else "no start with call times more than 1 apart")
say(f"called by only one of the two: {len(one)} starts; smallest largest-stretch among them: {min(one):.3e}" if one else "none called by only one")
say()
for lim in (1e8, 1e9, 1e10, 1e11, 1e12):
    s = [r for r in rows if D(r) and r["big"] < lim]
    say(f"limit {lim:.0e}: double would settle {len(s)} of {len(rows)} starts ({100 * len(s) / len(rows):.0f}%); of those, double-double names a different body for {sum(1 for r in s if Q(r) and r['qb'] != r['db'])}, and makes no call for {sum(1 for r in s if not Q(r))}")
open(os.path.join(d, f"stretch_limit-summary{tag}.txt"), "w", encoding="utf8").write("\n".join(out) + "\n")
