# Pictures of the level-15 island-A sweep so far (island_sweep.jl): the reason map over the whole window from every
# tile file present, then the paper and tint pictures from it (picture_reasons.py, one pixel per start).
#   python slop/escape-run/picture_sweep.py [scale, default 1] [folder holding the tile files, default sweep-15]
# (2026-12-07: the returned whole sweep is in sweep-15-andrew/island-A-2-3-4-sweep-15/files, audited: audit_sweep.*)
# -> output/escape-engine/reasons/2-3-4-sweep-15.{npz,png,txt}, pictures/2-3-4-sweep-15-{paper,tint}.png
# Tiles not run yet are light grey (reason 0) in the reason map and in the pictures.
import os, sys, glob, re, subprocess
here = os.path.dirname(os.path.abspath(__file__))
exp = os.path.join(here, "..", "escape-engine-experiments")
runs = os.path.join(here, "..", "..", "output", "escape-engine", "runs")
S = sys.argv[1] if len(sys.argv) > 1 else "1"
d = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.join(runs, "masses-2-3-4", "sweep-15")
key = lambda p: int(re.search(r"tile-(\d+)", p).group(1))
first = sorted([p for p in glob.glob(os.path.join(d, "tile-*.txt")) if re.search(r"tile-\d+\.txt$", p)], key=key)
later = sorted(glob.glob(os.path.join(d, "tile-*-t1e4.txt")), key=key)
free = sorted(glob.glob(os.path.join(d, "tile-*-free.txt")), key=key)
skips = sorted(glob.glob(os.path.join(d, "tile-*-skipped.txt")), key=key)
with open(os.path.join(d, "skipped-all.txt"), "w") as out:
    for f in skips: out.write(open(f).read())
rel = lambda p: os.path.relpath(p, runs).replace("\\", "/")
files = ",".join(rel(p) for p in first + later + free)
plan = [list(map(int, l.split())) for l in open(os.path.join(here, "sweep-input", "2-3-4-island-A", "plan.txt"))]
a0 = min(p[1] for p in plan); a1 = max(p[2] for p in plan); b0 = min(p[3] for p in plan); b1 = max(p[4] for p in plan)
print(f"{len(first)} tiles with a first pass, {len(later)} with a rerun, {len(free)} with a free run")
subprocess.run([sys.executable, os.path.join(exp, "reason_map.py"), "15", "2-3-4-sweep-15", files,
                "skipped=" + rel(os.path.join(d, "skipped-all.txt")), f"window={a0},{a1},{b0},{b1}"], check=True)
subprocess.run([sys.executable, os.path.join(exp, "picture_reasons.py"), "2-3-4-sweep-15", "2,3,4", S], check=True)
