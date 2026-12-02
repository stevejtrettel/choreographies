#!/bin/bash
# Deep zooms on equal-mass tiles, in the configuration measured on 2026-11-24 (see the brief): a uniform base two
# levels below the target laid over the tile, then one go to the target with factor 16 and strand-following.
#   bash slop/escape-engine-experiments/zoom_tiles.sh <uniform base level> <target level> <threads> <name a0 a1 b0 b1> ...
#   each tile: its name and its window in level-11 coordinates (as in escape-engine-experiments/sheet-wedge14f.txt)
# The base file is seeded with the points already computed in the tile (wedge-double.txt and adaptive-wedge14f),
# so only the missing ones are run. With EXTRAS=1 in the environment every point carries its label (src/labels.jl):
# then nothing is seeded, because the earlier points have no labels, and the directories are named zoomx-<name>. Everything resumes from its files if interrupted: run the same command again.
# FACTOR=<f> in the environment changes the rule's factor (default 16).
#   -> output/escape-engine/runs/adaptive-zoom-<name>/  (base.txt, level-*.txt, split-*.txt, finished-*.txt, summary.txt)
cd "$(dirname "$0")/.."; export PYTHONIOENCODING=utf-8
BL=$1; T=$2; TH=$3; shift 3; R=../output/escape-engine/runs; k=$((2**(BL-11)))
while [ $# -ge 5 ]; do
  name=$1; a0=$2; a1=$3; b0=$4; b1=$5; shift 5; Z=zoom${EXTRAS:+x}; d=$R/adaptive-$Z-$name; mkdir -p $d
  if [ ! -f $d/base.txt ] && [ -z "$EXTRAS" ]; then
    python - $BL $d/base.txt $((a0*k)) $((a1*k)) $((b0*k)) $((b1*k)) <<'PY'
import sys, os
BL, out, A0, A1, B0, B1 = int(sys.argv[1]), sys.argv[2], *map(int, sys.argv[3:7])
R = os.path.dirname(os.path.dirname(out)); n = 0
with open(out + ".part", "w", encoding="utf8", newline="\n") as o:
    for i, src in enumerate(["wedge-double.txt"] + [f"adaptive-wedge14f/level-{l}.txt" for l in range(12, BL + 1)]):
        p = os.path.join(R, src)
        if not os.path.exists(p): continue
        for j, line in enumerate(open(p, encoding="utf8")):
            if line.startswith("#"):
                if i == 0 and j < 2: o.write(line)          # the settings line and the column line, once
                continue
            c = line.split(None, 3)
            if len(c) < 4: continue
            l = int(c[0])
            if l > BL: continue
            s = 2 ** (BL - l); a = int(c[1]) * s; b = int(c[2]) * s
            if A0 <= a <= A1 and B0 <= b <= B1: o.write(line); n += 1
os.replace(out + ".part", out); print("seeded", n, "existing points")
PY
  fi
  date "+$name: uniform level $BL started %H:%M:%S"
  julia -t $TH --project=../compute escape-engine-experiments/uniform_patch.jl $BL $((a0*k)) $((a1*k)) $((b0*k)) $((b1*k)) adaptive-$Z-$name/base.txt | tail -1
  date "+$name: subdivision to level $T started %H:%M:%S"
  ADAPTIVE_FACTOR=${FACTOR:-16} ADAPTIVE_BASE=adaptive-$Z-$name/base.txt julia -t $TH --project=../compute escape-engine-experiments/adaptive.jl $BL $T $Z-$name > /dev/null 2>&1
  date "+$name: finished %H:%M:%S"; grep "cells split\|done" $d/summary.txt | tail -4 | cut -c1-200
done
