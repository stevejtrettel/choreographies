#!/bin/bash
# 8:8:9 (Steve, 2026-12-05: "a pretty big looking island I want to explore"). Pilot level 8 on the lower half found one
# large rim cluster of undecided starts (core 675 at level 8, (u, v) = (+1.335, -0.303), collinear, the mass-9 body in
# the middle). Rerun of 150 core starts to 1e4: 21% stable, 79% past the stretch limit; without the limit 121 of 150 still
# bound at 1e4. So a large sticky region with stable starts on its rim side. Window J (level-10 a 880..1024,
# b -384..-80): uniform level 10, undecided rerun to 1e4, level 11 full, free run of its chaotic starts.
# Log: runs/masses-8-8-9/island.log. Resumes from its files.
cd "$(dirname "$0")/.."; export MASSES=8,8,9; LOG=../output/escape-engine/runs/masses-8-8-9/island.log
W="880 1024 -384 -80"
date "+island J started %F %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/uniform_patch.jl 10 $W masses-8-8-9/patch-J-10.txt >> $LOG 2>&1
date "+level 10 rerun started %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/rerun_long.jl masses-8-8-9/patch-J-10.txt 10 10000 masses-8-8-9/patch-J-10-t1e4.txt >> $LOG 2>&1
date "+level 11 full started %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/island_zoom.jl 11 full J $W >> $LOG 2>&1
julia -t 8 --project=. experiments/island_free.jl 11 J >> $LOG 2>&1
date "+island J finished %H:%M:%S" >> $LOG
