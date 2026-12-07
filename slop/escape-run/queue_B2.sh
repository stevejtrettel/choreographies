#!/bin/bash
# Paper zoom figures: the outer frame B around night region X on the 2:3:4 disc (picker: level 10, 529 x 739),
# computed at level 11, a -1342..-286, b -464..1012 (1057 x 1477). Waits for queue_B.sh.
R=output/escape-engine/runs; LOG=$R/zoom-regions.log; STOP=$R/regions-STOP; J="julia -t 8 --project=compute/studies/escape"
say() { date "+$1 %F %H:%M:%S" >> $LOG; }
until grep -q "B-1-2-2 finished\|stopped before" $LOG; do sleep 60; done
[ -f $STOP ] && exit 0
export MASSES=2,3,4; f=zoom-regions/B-2-3-4.txt
say "B-2-3-4 region (level 11, a -1342..-286, b -464..1012)"; $J slop/escape-run/uniform_patch.jl 11 -1342 -286 -464 1012 $f >> $LOG 2>&1
[ -f $STOP ] && { say "stopped before B-2-3-4 rerun"; exit 0; }
say "B-2-3-4 rerun to 1e4"; $J slop/escape-run/rerun_long.jl $f 11 10000 zoom-regions/B-2-3-4-t1e4.txt >> $LOG 2>&1
say "B-2-3-4 finished"
