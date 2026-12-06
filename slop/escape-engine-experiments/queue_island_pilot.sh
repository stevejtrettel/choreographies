#!/bin/bash
# Pilot for the accurate 2:3:4 island-A picture (Steve, 2026-12-06: "refine only where it matters", strips and edge).
# Two level-13 tiles of 64 x 64 cells: EDGE (island edge + sea) a -4272..-4208 b 6880..6944, STRIP (escape strips,
# no island) a -4496..-4432 b 6560..6624. On each: adaptive 13 -> 15 (strand-following) from the combined base
# runs/masses-2-3-4/patch-A-base-13.txt, then uniform level 15 everywhere, to compare picture and cost. All at tmax 1000.
# Resumes from its files. Stop: touch runs/pilot-STOP (checked between steps), or experiments/stop_grey.ps1-style kill.
cd "$(dirname "$0")/.."; export MASSES=2,3,4; R=../output/escape-engine/runs; LOG=$R/masses-2-3-4/pilot.log
step() { [ -f $R/pilot-STOP ] && { echo "stopped at STOP file $(date +%T)" >> $LOG; exit 0; }; echo "$1 started $(date '+%F %T')" >> $LOG; }
export ADAPTIVE_BASE=masses-2-3-4/patch-A-base-13.txt
step "adaptive edge";  julia -t 8 --project=. experiments/adaptive.jl 13 15 2-3-4-pilot-edge  -4272 -4208 6880 6944 >> $LOG 2>&1
step "adaptive strip"; julia -t 8 --project=. experiments/adaptive.jl 13 15 2-3-4-pilot-strip -4496 -4432 6560 6624 >> $LOG 2>&1
step "uniform edge";   julia -t 8 --project=. experiments/uniform_patch.jl 15 -17088 -16832 27520 27776 masses-2-3-4/pilot-edge-15.txt >> $LOG 2>&1
step "uniform strip";  julia -t 8 --project=. experiments/uniform_patch.jl 15 -17984 -17728 26240 26496 masses-2-3-4/pilot-strip-15.txt >> $LOG 2>&1
echo "pilot finished $(date +%T)" >> $LOG
