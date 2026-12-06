#!/bin/bash
# The dark dot of the 1:2:4 disc at 1:30 on the clock face (Steve, 2026-12-05). At level 9, 33 undecided starts around
# lattice (-375, 332) with no core; rerun to 1e4: 10 stable, scattered. Here: a uniform level-12 patch over the spot
# (level-9 a -383..-367, b 324..340, so level-12 a -3064..-2936, b 2592..2720), then its undecided rerun to 1e4.
# Waits for the 1:2:2 island queue. Log: runs/masses-1-2-4/spot.log. Resumes from its files.
cd "$(dirname "$0")/.."; export MASSES=1,2,4; LOG=../output/escape-engine/runs/masses-1-2-4/spot.log
until grep -q "island I finished" ../output/escape-engine/runs/masses-2-2-1/island.log 2>/dev/null; do sleep 60; done
date "+spot patch level 12 started %F %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/uniform_patch.jl 12 -3064 -2936 2592 2720 masses-1-2-4/spot-12.txt >> $LOG 2>&1
julia -t 8 --project=. experiments/rerun_long.jl masses-1-2-4/spot-12.txt 12 10000 masses-1-2-4/spot-12-t1e4.txt >> $LOG 2>&1
date "+spot finished %H:%M:%S" >> $LOG
