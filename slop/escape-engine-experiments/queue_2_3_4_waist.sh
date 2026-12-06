#!/bin/bash
# The waist of 2:3:4 island A (Steve, 2026-12-06: check the straight cut). At level 13 two crisp straight edges cross
# in an X at about level-13 (a, b) = (-4278, 6794); two sectors stable (the lobes), two chaotic. Here a uniform level-15
# box over level-13 a -4290..-4266, b 6782..6806 (level 15 a -17160..-17064, b 27128..27224), with the syzygy labels
# (EXTRAS=1), then its undecided rerun to 1e4. Log: runs/masses-2-3-4/waist.log. Resumes from its files.
cd "$(dirname "$0")/.."; export MASSES=2,3,4; LOG=../output/escape-engine/runs/masses-2-3-4/waist.log
date "+waist level 15 started %F %H:%M:%S" >> $LOG
EXTRAS=1 julia -t 8 --project=. experiments/uniform_patch.jl 15 -17160 -17064 27128 27224 masses-2-3-4/waist-15.txt >> $LOG 2>&1
julia -t 8 --project=. experiments/rerun_long.jl masses-2-3-4/waist-15.txt 15 10000 masses-2-3-4/waist-15-t1e4.txt >> $LOG 2>&1
date "+waist finished %H:%M:%S" >> $LOG
