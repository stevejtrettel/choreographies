#!/bin/bash
# The 1:2:2 island (run as masses 2,2,1), found 2026-12-05 by island_candidates.py + the rerun test: window I, level-10
# coordinates a -520..-400, b -940..-814 (patch-I-10.txt copied from base.txt). Undecided rerun to 1e4, level 11 in full
# (the skip test at these masses), level 12 with interior skipping, each followed by a free run of its chaotic starts.
# Log: runs/masses-2-2-1/island.log. Resumes from its files.
cd "$(dirname "$0")/.."; export MASSES=2,2,1; LOG=../output/escape-engine/runs/masses-2-2-1/island.log
W="-520 -400 -940 -814"
date "+island I started %F %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/rerun_long.jl masses-2-2-1/patch-I-10.txt 10 10000 masses-2-2-1/patch-I-10-t1e4.txt >> $LOG 2>&1
date "+level 11 full started %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/island_zoom.jl 11 full I $W >> $LOG 2>&1
julia -t 8 --project=. experiments/island_free.jl 11 I >> $LOG 2>&1
date "+level 12 skip started %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/island_zoom.jl 12 skip I $W >> $LOG 2>&1
julia -t 8 --project=. experiments/island_free.jl 12 I >> $LOG 2>&1
date "+island I finished %H:%M:%S" >> $LOG
