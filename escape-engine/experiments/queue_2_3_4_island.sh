#!/bin/bash
# Second part of the 2:3:4 queue (2026-12-05): after queue_2_3_4.sh has finished, on 8 threads:
#   the chaotic (uncertain) starts of island window A at level 11 run on without the stretch limit (island_free.jl;
#   first, so its cost is measured before the deeper levels), then for each of levels 12 and 13: the level with interior
#   skipping (island_zoom.jl, margin 1), then its chaotic starts without the limit.
# Log: the same queue.log. Resumes from its files: rerun the same command.
cd "$(dirname "$0")/.."; export MASSES=2,3,4; LOG=../output/escape-engine/runs/masses-2-3-4/queue.log
until grep -q "queue finished" $LOG 2>/dev/null; do sleep 60; done
free() { date "+island level $1 free run started %H:%M:%S" >> $LOG
         julia -t 8 --project=. experiments/island_free.jl $1 A >> $LOG 2>&1
         date "+island level $1 free run finished %H:%M:%S" >> $LOG; }
free 11
for L in ${LEVELS:-12 13}; do
  date "+island level $L skip started %H:%M:%S" >> $LOG
  julia -t 8 --project=. experiments/island_zoom.jl $L skip A -592 -496 800 904 >> $LOG 2>&1
  date "+island level $L finished %H:%M:%S" >> $LOG
  free $L
done
date "+island queue finished %H:%M:%S" >> $LOG
