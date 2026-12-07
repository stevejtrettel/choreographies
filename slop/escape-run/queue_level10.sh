#!/bin/bash
# Take the level-9 whole discs 1:2:4 and 1:1.1:1.21 to level 10 (Steve, 2026-12-06), then rerun their new starts
# undecided at t = 1000 to 1e4 (the level-9 ones were rerun already: rerun-level-9-t1e4.txt).
#   bash slop/escape-run/queue_level10.sh            (from the repository root; resumes from its files)
# Output per disc, in runs/masses-<m>/: level-10.txt (the 2,470,624 new starts), rerun-level-10-t1e4.txt.
# Stop: touch output/escape-engine/runs/level10-STOP (stops before the next step); then end the julia process tree.
# Log: output/escape-engine/runs/level10.log
R=output/escape-engine/runs; LOG=$R/level10.log; STOP=$R/level10-STOP
step() { [ -f $STOP ] && { date "+stopped before $1 %F %H:%M:%S (STOP file)" >> $LOG; exit 0; }; date "+$1 started %F %H:%M:%S" >> $LOG; }
for m in 1,2,4 1,1.1,1.21; do
    d=masses-$(echo $m | tr , -)
    [ -f $R/$d/level-10.txt ] || cp $R/$d/pilot-level-10.txt $R/$d/level-10.txt     # the pilot's 4,000 starts
    step "$d level 10"
    MASSES=$m julia -t 8 --project=compute/studies/escape slop/escape-run/disc_level.jl 10 $d/level-10.txt >> $LOG 2>&1
    step "$d level-10 rerun to 1e4"
    MASSES=$m julia -t 8 --project=compute/studies/escape slop/escape-run/rerun_long.jl $d/level-10.txt 10 10000 $d/rerun-level-10-t1e4.txt >> $LOG 2>&1
done
date "+level-10 queue finished %F %H:%M:%S" >> $LOG
