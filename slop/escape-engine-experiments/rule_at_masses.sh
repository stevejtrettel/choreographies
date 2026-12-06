#!/bin/bash
# Does the subdivision rule find structure at other masses as it does at equal masses?
#   MASSES=1,1,2 bash slop/escape-engine-experiments/rule_at_masses.sh <base level> <target level> <threads>
# Three patches of 32 x 32 base cells at seeded random places of the domain: uniform at the target level (truth),
# then subdivided base -> target in one go without and with strand-following; scored with score_window.py.
#   -> output/escape-engine/experiments/rule_at_masses-<tag>.txt
cd "$(dirname "$0")/.."; export PYTHONIOENCODING=utf-8
base=$1; target=$2; threads=$3; tag=$(echo $MASSES | tr ',' '-'); k=$((2**(target-base)))
out=../output/escape-engine/experiments; res=$out/rule_at_masses-$tag.txt; : > $res
python - $base > $out/rule_at_masses-patches-$tag.txt <<'PY'
import random, sys, os
N = 2 ** int(sys.argv[1]); m = [float(x) for x in os.environ["MASSES"].split(",")]
half = m[0] == m[1]
random.seed(20261124); n = 0
while n < 3:
    a = random.randrange(-N, N - 32); b = random.randrange(-N, -33 if half else N - 32)
    if all(x * x + y * y < N * N for x in (a, a + 32) for y in (b, b + 32)) and not (a <= 0 <= a + 32 and b <= 0 <= b + 32):
        print(a, b); n += 1
PY
i=0
while read A B; do i=$((i+1))
  julia -t $threads --project=../compute escape-engine-experiments/uniform_patch.jl $target $((k*A)) $((k*(A+32))) $((k*B)) $((k*(B+32))) truth-$tag/patch-$i.txt | tail -1
  cp ../output/escape-engine/runs/truth-$tag/patch-$i.txt $out/itinerary-truth-$tag-$i.txt
  ADAPTIVE_NOFOLLOW=1 julia -t $threads --project=../compute escape-engine-experiments/adaptive.jl $base $target rule-$tag-plain-$i $A $((A+32)) $B $((B+32)) > /dev/null 2>&1
  julia -t $threads --project=../compute escape-engine-experiments/adaptive.jl $base $target rule-$tag-follow-$i $A $((A+32)) $B $((B+32)) > /dev/null 2>&1
  for v in plain follow; do
    echo "patch $i (a $A, b $B) $v: $(python escape-engine-experiments/score_window.py truth-$tag-$i masses-$tag/base.txt adaptive-rule-$tag-$v-$i | sed -n '1p;3p' | sed 's/runs .*//; s/  counting coloured cells too: //' | tr '\n' ' ' | cut -c1-260); new points $(cat ../output/escape-engine/runs/adaptive-rule-$tag-$v-$i/level-*.txt | grep -vc '^#')" >> $res
  done
done < <(tr -d '\r' < $out/rule_at_masses-patches-$tag.txt)
date "+finished %H:%M:%S"; cat $res
