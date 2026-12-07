#!/bin/bash
# Paper zoom figures (Steve 2026-12-07): the outer frame B around night region S on the 1:2:2 disc, drawn in the picker
# (level 10 a -526..-36, b -685..-45, 491 x 641), computed at level 11 (981 x 1281) so its panel matches the others.
# Pilot 7.37 ms (cores shared with the S2 rerun), 2.8% undecided. Waits for queue_deeper.sh.
R=output/escape-engine/runs; LOG=$R/zoom-regions.log; STOP=$R/regions-STOP; J="julia -t 8 --project=compute/studies/escape"
say() { date "+$1 %F %H:%M:%S" >> $LOG; }
until grep -q "deeper finished\|stopped before" $LOG; do sleep 60; done
[ -f $STOP ] && exit 0
export MASSES=2,2,1; f=zoom-regions/B-1-2-2.txt
say "B-1-2-2 region (level 11, a -1052..-72, b -1370..-90)"; $J slop/escape-run/uniform_patch.jl 11 -1052 -72 -1370 -90 $f >> $LOG 2>&1
[ -f $STOP ] && { say "stopped before B-1-2-2 rerun"; exit 0; }
say "B-1-2-2 rerun to 1e4"; $J slop/escape-run/rerun_long.jl $f 11 10000 zoom-regions/B-1-2-2-t1e4.txt >> $LOG 2>&1
say "B-1-2-2 finished"
