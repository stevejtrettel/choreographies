#!/bin/bash
# Two candidate fixes for gaps in strands, alone and together, on the six level-14 truth patches of staging_loss.sh:
#   follow  = re-test the neighbours of split cells (ADAPTIVE_FOLLOW)
#   factor  = the rule's upper limit, 4 (in use) against 16 and 64 (ADAPTIVE_FACTOR)
# Each variant: base 11 to 14 in one go in each patch; scored with score_window.py against the uniform truth.
#   bash slop/escape-engine-experiments/gap_fixes.sh  -> output/escape-engine/experiments/gap_fixes.txt
cd "$(dirname "$0")/.."; export PYTHONIOENCODING=utf-8
out=../output/escape-engine/experiments; : > $out/gap_fixes.txt
for v in "4 0" "4 1" "16 0" "16 1" "64 0" "64 1"; do set -- $v; F=$1; FOL=$2
  reached=0; total=0; pts=0; wrong=0; i=0
  while read A B; do i=$((i+1)); name=gap-f$F-follow$FOL-$i
    if [ ! -f ../output/escape-engine/runs/adaptive-$name/summary.txt ] || ! grep -q "done in" ../output/escape-engine/runs/adaptive-$name/summary.txt; then
      if [ $FOL = 1 ]; then ADAPTIVE_FOLLOW=1 ADAPTIVE_FACTOR=$F julia -t 18 --project=../compute escape-engine-experiments/adaptive.jl 11 14 $name $A $((A+32)) $B $((B+32)) > /dev/null 2>&1
      else ADAPTIVE_FACTOR=$F julia -t 18 --project=../compute escape-engine-experiments/adaptive.jl 11 14 $name $A $((A+32)) $B $((B+32)) > /dev/null 2>&1; fi
    fi
    line=$(python escape-engine-experiments/score_window.py truth14-$i wedge-double.txt adaptive-$name | tail -1)
    r=$(echo "$line" | sed 's/.*reached \([0-9]*\) of the resolved.*/\1/'); w=$(echo "$line" | sed 's/.*verdict: \([0-9]*\) of.*/\1/')
    t=$(python escape-engine-experiments/score_window.py truth14-$i wedge-double.txt adaptive-$name | head -1 | sed 's/.*resolved \([0-9]*\) .*/\1/')
    n=$(cat ../output/escape-engine/runs/adaptive-$name/level-*.txt | grep -vc "^#")
    reached=$((reached+r)); total=$((total+t)); pts=$((pts+n)); wrong=$((wrong+w))
    echo "   factor $F follow $FOL patch $i: reached $r of $t, new points $n" >> $out/gap_fixes.txt
  done < <(tr -d '\r' < $out/staging_loss-patches.txt)
  echo "factor $F follow $FOL: reached $reached of $total, new points $pts, wrong inside coloured cells $wrong" | tee -a $out/gap_fixes.txt
done
