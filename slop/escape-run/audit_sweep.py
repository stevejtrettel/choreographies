# Audit of a returned island-A sweep (2026-12-07: the results came back from a distributed run, 4 hosts, 7 machine
# ids, 6 worker "version" labels that are not commits of this repository; layout config.json + results.jsonl + files/,
# not the tarball of HANDOFF.md). Checks, per tile of the plan, nothing recomputed:
#   - the computed starts (tile-k.txt) and the skipped ones (tile-k-skipped.txt) cover the tile's level-15 points
#     exactly once each;
#   - tile-k-t1e4.txt holds exactly the starts undecided at t = 1000; tile-k-free.txt exactly the starts that ended
#     uncertain (chaotic) at t = 1000 or at 1e4 (as sweep_free.jl); every file's settings line is the expected one;
#   - results.jsonl counts per tile (final verdicts, after the 1e4 rerun) agree with the files; no error rows.
# Points of a tile in neither file go to missing.txt (tile a b), to test against the start domain (audit_sweep.jl).
# Also writes sample-<stage>.txt: a random sample of starts per worker version for recomputation (audit_sweep.jl).
#   python slop/escape-run/audit_sweep.py <folder holding config.json>
import sys, os, json, collections, random
D = sys.argv[1]; F = os.path.join(D, "files")
cfg = json.load(open(os.path.join(D, "config.json")))
R = [json.loads(l) for l in open(os.path.join(D, "results.jsonl"))]
H = {"t": cfg["headers"]["t"][0], "4": cfg["headers"]["4"][0], "f": cfg["headers"]["f"][0], "q": cfg["headers"]["q"][0]}
EXPECT = {   # what our own runner writes for these stages (island_sweep.jl, sweep_free.jl, frequencies.jl at 4f0c285)
    "t": "# escape-engine run: method=Vern9 numbers=Float64 derivatives=true tol=1.0e-12 ratio=0.1 margin=5.0 stretch_limit=1.0e10 tmax=1000.0 masses=(0.6666666666666666, 1.0, 1.3333333333333333) maxsteps=5000000",
    "4": "# escape-engine run: method=Vern9 numbers=Float64 derivatives=true tol=1.0e-12 ratio=0.1 margin=5.0 stretch_limit=1.0e10 tmax=10000.0 masses=(0.6666666666666666, 1.0, 1.3333333333333333) maxsteps=5000000",
    "f": "# escape-engine run: method=Vern9 numbers=Float64 derivatives=false tol=1.0e-12 ratio=0.1 margin=5.0 stretch_limit=1.0e10 tmax=20000.0 masses=(0.6666666666666666, 1.0, 1.3333333333333333) maxsteps=5000000",
}
def to15(L, a, b): s = 2 ** (15 - L); return a * s, b * s
def rows(path):
    head, out = None, []
    if not os.path.exists(path): return None, []
    for l in open(path):
        if l.startswith("#"):
            head = head or l.strip(); continue
        c = l.split()
        if c: out.append(c)
    return head, out
version = {(r["tile"], r["a"]): r["version"] for r in R}
host = {(r["tile"], r["a"]): r["host"] for r in R}
problems = []; tot = collections.Counter(); samples = collections.defaultdict(list); missing = open(os.path.join(D, "missing.txt"), "w")
per_tile = collections.defaultdict(collections.Counter)
for r in R:
    for k in ("starts", "skipped", "escaped", "uncertain", "undecided", "errors", "rerun", "free", "freq"): per_tile[r["tile"]][k] += r.get(k, 0)
for k, a0, a1, b0, b1 in cfg["plan"]:
    want = {(a, b) for a in range(a0, a1 + 1) for b in range(b0, b1 + 1)}
    h1, t1 = rows(os.path.join(F, f"tile-{k}.txt"))
    _, sk = rows(os.path.join(F, f"tile-{k}-skipped.txt"))
    h4, t4 = rows(os.path.join(F, f"tile-{k}-t1e4.txt"))
    hf, tf = rows(os.path.join(F, f"tile-{k}-free.txt"))
    hq, tq = rows(os.path.join(F, f"tile-{k}-freq.txt"))
    for h, s in ((h1, "t"), (h4, "4"), (hf, "f")):
        if h is not None and h != EXPECT[s]: problems.append(f"tile {k}: settings line of stage {s} differs: {h}")
    comp = [to15(int(c[0]), int(c[1]), int(c[2])) for c in t1]
    skip = [(int(c[0]), int(c[1])) for c in sk]
    got = comp + skip
    if len(got) != len(set(got)): problems.append(f"tile {k}: {len(got) - len(set(got))} points twice")
    if set(got) != want: problems.append(f"tile {k}: covers {len(set(got) & want)} of {len(want)}, {len(set(got) - want)} outside")
    oc = collections.Counter(c[3] for c in t1)
    und = {tuple(c[:3]) for c in t1 if c[3] == "undecided"}
    unc = {tuple(c[:3]) for c in t1 if c[3] == "uncertain"} | {tuple(c[:3]) for c in t4 if c[3] == "uncertain"}
    fin = collections.Counter(c[3] for c in t1 if c[3] != "undecided") + collections.Counter(c[3] for c in t4)
    if {tuple(c[:3]) for c in t4} != und: problems.append(f"tile {k}: t1e4 has {len(t4)} rows for {len(und)} undecided")
    if {tuple(c[:3]) for c in tf} != unc: problems.append(f"tile {k}: free has {len(tf)} rows for {len(unc)} uncertain at 1000 or 1e4")
    for a, b in sorted(want - set(got)): missing.write(f"{k} {a} {b}\n")
    if oc.get("error", 0) or oc.get("failed", 0): problems.append(f"tile {k}: {oc.get('error', 0)} error, {oc.get('failed', 0)} failed rows")
    pt = per_tile[k]
    if pt["starts"] != len(t1) or pt["skipped"] != len(skip) or pt["escaped"] != fin.get("escaped", 0) or pt["uncertain"] != fin.get("uncertain", 0) or pt["undecided"] != fin.get("undecided", 0) or pt["rerun"] != len(t4) or pt["free"] != len(tf) or pt["freq"] != len(tq):
        problems.append(f"tile {k}: results.jsonl {dict(pt)} vs files starts {len(t1)} skipped {len(skip)} final {dict(fin)} t1e4 {len(t4)} free {len(tf)} freq {len(tq)}")
    tot.update(oc); tot["skipped"] += len(skip); tot["t1e4"] += len(t4); tot["free"] += len(tf); tot["freq"] += len(tq)
    tot.update(collections.Counter("t1e4 " + c[3] for c in t4)); tot["missing"] += len(want - set(got))
    tot.update(collections.Counter("free " + c[3] for c in tf))
    for c in t1: samples[("t", version[(k, to15(int(c[0]), int(c[1]), int(c[2]))[0])])].append(c)
    for c in t4: samples[("4", version[(k, to15(int(c[0]), int(c[1]), int(c[2]))[0])])].append(c)
    for c in tf: samples[("f", version[(k, to15(int(c[0]), int(c[1]), int(c[2]))[0])])].append(c)
missing.close(); print("tiles", len(cfg["plan"]), "| totals", dict(tot))
print("problems:", len(problems)); [print("  " + p) for p in problems[:40]]
rng = random.Random(20261207); N = {"t": 300, "4": 60, "f": 60}
for st in ("t", "4", "f"):
    with open(os.path.join(D, f"sample-{st}.txt"), "w") as fh:
        for (s, v), lst in sorted(samples.items()):
            if s != st: continue
            pick = rng.sample(lst, min(N[st], len(lst)))
            for c in pick: fh.write(v + " " + " ".join(c) + "\n")
        print(f"sample-{st}.txt:", {v: min(N[st], len(lst)) for (s, v), lst in sorted(samples.items()) if s == st})
