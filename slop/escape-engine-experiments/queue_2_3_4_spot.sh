#!/bin/bash
# The second 2:3:4 island candidate of the level-10 disk (island_candidates-2-3-4-level-10): core 8, size 49, at
# (u, v) = (-0.186, -1.390) by the bottom rim, collinear with body 2 (mass 3) in the middle; level-10 a -137..-132,
# b -1015..-994. Here: a uniform level-12 patch over it (level-10 a -150..-120, b -1024..-984, so level-12
# a -600..-480, b -4096..-3936), then its undecided rerun to 1e4. Log: runs/masses-2-3-4/spot.log. Resumes from files.
cd "$(dirname "$0")/.."; export MASSES=2,3,4; LOG=../output/escape-engine/runs/masses-2-3-4/spot.log
date "+spot patch level 12 started %F %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/uniform_patch.jl 12 -600 -480 -4096 -3936 masses-2-3-4/spot-12.txt >> $LOG 2>&1
julia -t 8 --project=. experiments/rerun_long.jl masses-2-3-4/spot-12.txt 12 10000 masses-2-3-4/spot-12-t1e4.txt >> $LOG 2>&1
date "+spot finished %H:%M:%S" >> $LOG
