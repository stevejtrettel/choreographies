#!/bin/bash
# The 2:3:4 queue agreed with Steve, 2026-12-05, on 8 threads (the machine's test recommends 8 workers):
#   1. island patch A at level 11, everything computed: the test of skipping island interiors
#   2. the whole disk uniform to level 10, then its undecided starts rerun to t = 1e4
# Log: output/escape-engine/runs/masses-2-3-4/queue.log. Everything resumes from its files: rerun the same command.
cd "$(dirname "$0")/.."; export MASSES=2,3,4; LOG=../output/escape-engine/runs/masses-2-3-4/queue.log
date "+queue started %F %H:%M:%S" >> $LOG
date "+island level 11 full started %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/island_zoom.jl 11 full A -592 -496 800 904 >> $LOG 2>&1
date "+disk level 10 started %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/wedge_levels.jl 10 >> $LOG 2>&1
date "+disk level 10 rerun to 1e4 started %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/rerun_long.jl masses-2-3-4/base.txt 10 10000 masses-2-3-4/rerun-level-10-t1e4.txt >> $LOG 2>&1
date "+queue finished %F %H:%M:%S" >> $LOG
