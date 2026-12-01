# Scores the runs of settings_compare.jl against the earlier pipeline's final verdicts (up to 64 digits) for the
# same points (level-6 points are nodes of the old 1024 grid).
#   python escape-engine/experiments/settings_compare.py  -> printed and output/escape-engine/experiments/settings_compare.txt
import json, os, glob
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output")
def jl(p):
    out = []
    if os.path.exists(p):
        for line in open(p, encoding="utf8"):
            try: out.append(json.loads(line))
            except Exception: pass
    return out
old = {}
for r in jl(os.path.join(root, "escape-wedge", "stage1.jsonl")):
    if r["code"] < 3: old[(r["k"] - 512, r["l"] - 512)] = r["code"] + 1
d3 = os.path.join(root, "escape-maps", "1-1-1", "stage3")
if os.path.isdir(d3):
    for f in os.listdir(d3):
        for r in jl(os.path.join(d3, f)):
            if r.get("val") != 1 and r.get("code", 9) < 3: old[(2 * r["i"] + 1 - 512, 2 * r["j"] + 1 - 512)] = r["code"] + 1
for f in ("pilot.jsonl", "run.jsonl"):
    for r in jl(os.path.join(root, "escape-wedge", f)):
        if r.get("kind") == "main" and r.get("code", 9) < 3: old[(r["k"] - 512, r["l"] - 512)] = r["code"] + 1
lines = ["setting            starts  escaped  uncertain  undecided  failed   same as old  DIFFERENT  old undecided   steps (millions)"]
def key(p):
    b = os.path.basename(p)[:-4]; k, v = b.split("-", 1); return (k, float(v))
for path in sorted(glob.glob(os.path.join(root, "escape-engine", "runs", "settings", "*.txt")), key=key):
    n = esc = unc = und = fail = same = diff = oldno = 0; steps = 0
    for line in open(path, encoding="utf8"):
        if line.startswith("#"): continue
        c = line.split()
        if len(c) < 21: continue
        n += 1; steps += int(c[7]); s = 2 ** (9 - int(c[0])); p = (int(c[1]) * s, int(c[2]) * s)
        if c[3] == "escaped":
            esc += 1
            if p not in old: oldno += 1
            elif old[p] == int(c[4]): same += 1
            else: diff += 1
        elif c[3] == "uncertain": unc += 1
        elif c[3] == "undecided": und += 1
        else: fail += 1
    lines.append(f"{os.path.basename(path)[:-4]:<18} {n:6d} {esc:8d} {unc:10d} {und:10d} {fail:7d} {same:13d} {diff:10d} {oldno:14d} {steps / 1e6:18.2f}")
open(os.path.join(root, "escape-engine", "experiments", "settings_compare.txt"), "w", encoding="utf8").write("\n".join(lines) + "\n")
print("\n".join(lines))
