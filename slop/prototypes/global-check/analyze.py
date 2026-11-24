# Statistics of the overnight comparison (NOTES.md §2) and the boundary trust labels.
# Run: python3 slop/prototypes/global-check/analyze.py
#   → prints the tables; writes output/global-check/trust.json:
#     { "<problem>/<id>": "trusted" | "untrusted" } for every boundary initial condition that ran.
# Trusted: ours and the global regularization agree on how the run ended and (for lost runs) on
# the return it ended at to within 10 % — i.e. the map's pixel (stable/lost, its shade) is the same.
import json, statistics as S
from collections import Counter, defaultdict

R = [json.loads(l) for l in open("output/global-check/overnight.jsonl") if l.strip()]
G = defaultdict(list)
for r in R: G[r["group"]].append(r)

def q(v, p): v = sorted(v); return v[min(len(v) - 1, int(p * len(v)))]
def fmt(x): return f"{x:.1e}"
def same_pixel(a, b):
    if (a["stopped"] == "returns") != (b["stopped"] == "returns"): return False
    if a["stopped"] == "returns": return True
    return abs(a["returns"] - b["returns"]) <= 0.1 * max(a["returns"], b["returns"])

print("check: ours reproduces the survey's outcome:", sum((r["ours"]["stopped"] == "returns") == (r["survey"] == "returns") for r in R), "/", len(R))
for g in ["eight-stable", "brake-stable", "eight-lost", "brake-lost", "brake-boundary", "eight-boundary"]:
    rows = G.get(g, [])
    if not rows: print(f"\n== {g}: none yet"); continue
    print(f"\n== {g}: {len(rows)} run")
    for k in ("global", "ours13"):
        if k not in rows[0]["kinds"]: continue
        both = [r for r in rows if r["ours"]["stopped"] == "returns" and r[k]["stopped"] == "returns"]
        print(f"  vs {k}: same outcome {sum(r['ours']['stopped'] == r[k]['stopped'] for r in rows)}/{len(rows)}, same pixel {sum(same_pixel(r['ours'], r[k]) for r in rows)}/{len(rows)}")
        for kk in ("10", "100", "1000", "5000", "10000"):
            v = [r[f"diff_{k}"][kk] for r in both if kk in r[f"diff_{k}"]]
            if v: print(f"    stable, max |Δ| by return {kk:>5}: median {fmt(S.median(v))}  90% {fmt(q(v, .9))}  max {fmt(max(v))}   (n={len(v)})")
        pics = [min(r[f"pic_{k}"].values()) for r in both]
        if pics: print(f"    stable, same picture (64² cells, worse view): median {S.median(pics):.3f}  10% {q(pics, .1):.3f}  min {min(pics):.3f}")
    for k in rows[0]["kinds"]:
        e = [r[k]["energy"] for r in rows if r[k]["stopped"] == "returns"]
        t = sum(r[k]["seconds"] for r in rows)
        if e: print(f"  {k:7s} stable energy error: median {fmt(S.median(e))} max {fmt(max(e))};  time {t / 3600:.2f} h")

trust = {}
for g in ("brake-boundary", "eight-boundary"):
    for r in G.get(g, []): trust[f"{r['problem']}/{r['id']}"] = "trusted" if same_pixel(r["ours"], r["global"]) else "untrusted"
json.dump(trust, open("output/global-check/trust.json", "w"))
c = Counter((k.split("/")[0], v) for k, v in trust.items())
print("\nboundary trust:", dict(c))
