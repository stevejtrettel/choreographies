#!/bin/bash
# Pictures and checks of one zoom tile made by zoom_tiles.sh with EXTRAS=1.
#   bash slop/escape-engine-experiments/tile_report.sh <name> a0 a1 b0 b1 <base level> <target level> [threads for the cell check, default 2]
#   window in level-11 coordinates. -> pictures/window-zoomx-<name>.png, -dim.png, -dim-half.png; the commonest labels;
#   the coloured cells checked at their centres (cell_check-zoomx-<name>.txt).
cd "$(dirname "$0")/.."; export PYTHONIOENCODING=utf-8
name=$1; a0=$2; a1=$3; b0=$4; b1=$5; BL=$6; T=$7; TH=${8:-2}; k=$((2**(BL-11))); d=../output/escape-engine/runs/adaptive-zoomx-$name
grep "cells split\|done" $d/summary.txt | cut -c1-200
(cd escape-engine-experiments && PICTURE_BASE=adaptive-zoomx-$name/base.txt python picture_window.py zoomx-$name $BL $BL $T $((a0*k)) $((a1*k)) $((b0*k)) $((b1*k)) | tail -4)
python - $name <<'PY'
import sys, collections, re, glob
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
name = sys.argv[1]; p = "../output/escape-engine/pictures/"
im = Image.open(p + f"window-zoomx-{name}-dim.png"); im.resize((im.width // 2, im.height // 2), Image.BOX).save(p + f"window-zoomx-{name}-dim-half.png")
shapes = collections.Counter(); n = dec = 0
for f in glob.glob(f"../output/escape-engine/runs/adaptive-zoomx-{name}/*.txt"):
    if not re.search(r"(base|level-\d+)\.txt$", f): continue
    for line in open(f, encoding="utf8"):
        if line.startswith("#"): continue
        c = line.split()
        if len(c) < 25: continue
        n += 1
        if c[3] != "escaped": continue
        dec += 1; shapes[re.sub(r"x\d+", "", c[22])] += 1
print(f"{n} starts with labels, {dec} decided ({100 * dec / max(1, n):.1f}%), {len(shapes)} label shapes; the commonest:")
for s, k in shapes.most_common(8): print(f"   {100 * k / max(1, dec):5.1f}%  {s}")
PY
julia -t $TH --project=../compute escape-engine-experiments/cell_check.jl zoomx-$name 2000 $((T-1)) $T 2>&1 | tail -2 | cut -c1-200
