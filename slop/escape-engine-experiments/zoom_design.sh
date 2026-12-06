#!/bin/bash
# Which zoom design finds the structure? Scored against a uniform truth patch (equal masses).
#   bash slop/escape-engine-experiments/zoom_design.sh <truth name> <target level> <threads> A B
#   truth: output/escape-engine/runs/truth-<name>/patch.txt, every point of the patch of 32 x 32 level-11 cells with
#   lower-left cell (A, B), at the target level (uniform_patch.jl), copied to experiments/itinerary-truth-<name>.txt.
# Designs: a uniform base (11 = the wedge's own, or finer, taken from the truth) and the rule's factor; all in one
# go to the target, with strand-following. Every design's points are points of the truth, so each run's files are
# seeded with the truth and nothing is computed again; the score then counts only the points the design asked for
# (those of its split cells), plus its uniform base.
#   -> output/escape-engine/experiments/zoom_design-<name>.txt
cd "$(dirname "$0")/.."; export PYTHONIOENCODING=utf-8
name=$1; T=$2; TH=$3; A=$4; B=$5; R=../output/escape-engine/runs; out=../output/escape-engine/experiments/zoom_design-$name.txt; : > $out
truth=$R/truth-$name/patch.txt
for v in "11 4" "11 16" "13 4" "13 16" "14 4" "14 16" "14 64"; do set -- $v; BL=$1; F=$2
  d=$R/adaptive-design-$name-b$BL-f$F; rm -rf $d $d-used; mkdir -p $d
  for l in $(seq $((BL+1)) $T); do cp $truth $d/level-$l.txt; done
  if [ $BL = 11 ]; then
    ADAPTIVE_FACTOR=$F julia -t $TH --project=../compute escape-engine-experiments/adaptive.jl 11 $T design-$name-b$BL-f$F $A $((A+32)) $B $((B+32)) > /dev/null 2>&1; base=wedge-double.txt; nbase=0
  else
    awk -v m=$BL 'substr($0,1,1)=="#" || $1 <= m' $truth > $d/base.txt
    ADAPTIVE_FACTOR=$F ADAPTIVE_BASE=adaptive-design-$name-b$BL-f$F/base.txt julia -t $TH --project=../compute escape-engine-experiments/adaptive.jl $BL $T design-$name-b$BL-f$F > /dev/null 2>&1
    base=adaptive-design-$name-b$BL-f$F/base.txt; nbase=$(grep -vc '^#' $d/base.txt)
  fi
  used=$(python escape-engine-experiments/used_points.py $d $BL $T)
  s=$(python escape-engine-experiments/score_window.py truth-$name $base adaptive-design-$name-b$BL-f$F-used | tail -2 | sed 's/; truth points inside.*//; s/  counting coloured cells too: //; s/  thin strands ([^)]*): [0-9]* points; //' | tr '\n' ' ')
  echo "base $BL, factor $F: uniform base points in the patch $nbase, points asked for above it $used | $s" | tee -a $out
done
