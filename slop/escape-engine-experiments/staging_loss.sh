#!/bin/bash
# How much did the staged whole-wedge run (11 to 13, then 14) lose against a one-go run 11 to 14?
# Six patches of 32 x 32 level-11 cells at seeded random places in the wedge. Each: uniform level 14 (the truth),
# a one-go adaptive run 11 -> 14, and the score of both runs (score_window.py).
#   bash slop/escape-engine-experiments/staging_loss.sh   -> output/escape-engine/experiments/staging_loss.txt
cd "$(dirname "$0")/.."; export PYTHONIOENCODING=utf-8
out=../output/escape-engine/experiments; : > $out/staging_loss.txt
python - <<'PY' > $out/staging_loss-patches.txt
import random
random.seed(20261124); n = 0
while n < 6:
    a = random.randrange(1, 2048 - 32); b = -random.randrange(33, 2048)
    ok = all(3 * x * x > y * y and x * x + y * y < 2048 ** 2 for x in (a, a + 32) for y in (b, b + 32))
    if ok: print(a, b); n += 1
PY
i=0
while read A B; do i=$((i+1))
  julia -t 18 --project=../compute escape-engine-experiments/uniform_patch.jl 14 $((8*A)) $((8*(A+32))) $((8*B)) $((8*(B+32))) truth14/patch-$i.txt | tail -1
  cp ../output/escape-engine/runs/truth14/patch-$i.txt $out/itinerary-truth14-$i.txt
  julia -t 18 --project=../compute escape-engine-experiments/adaptive.jl 11 14 onego14-$i $A $((A+32)) $B $((B+32)) > /dev/null 2>&1
  { echo "patch $i: level-11 a $A, b $B"; echo " staged:"; python escape-engine-experiments/score_window.py truth14-$i wedge-double.txt adaptive-wedge
    echo " one go:"; python escape-engine-experiments/score_window.py truth14-$i wedge-double.txt adaptive-onego14-$i | tail -2; } >> $out/staging_loss.txt
done < <(tr -d '\r' < $out/staging_loss-patches.txt)
date "+finished %H:%M:%S"; cat $out/staging_loss.txt | cut -c1-230
