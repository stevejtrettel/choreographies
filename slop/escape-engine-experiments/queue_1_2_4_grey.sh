#!/bin/bash
# Tier 1 of filling the grey (Steve, 2026-12-06: "choose one map and run every gray start first"): every start of the
# final 1:2:4 disc (runs/masses-1-2-4/base.txt, uniform level 9) undecided at t = 1000 rerun to 1e4. 21,879 starts.
# Waits for the 2:3:4 waist zoom. Log: runs/masses-1-2-4/grey.log. Resumes from its files.
cd "$(dirname "$0")/.."; export MASSES=1,2,4; LOG=../output/escape-engine/runs/masses-1-2-4/grey.log
until grep -q "waist finished" ../output/escape-engine/runs/masses-2-3-4/waist.log 2>/dev/null; do sleep 30; done
date "+grey rerun started %F %H:%M:%S" >> $LOG
julia -t 8 --project=. experiments/rerun_long.jl masses-1-2-4/base.txt 9 10000 masses-1-2-4/rerun-level-9-t1e4.txt >> $LOG 2>&1
date "+grey finished %H:%M:%S" >> $LOG
