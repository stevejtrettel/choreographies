#!/bin/bash
# Tier 1 of filling the grey for the four discs left (Steve, 2026-12-06: queue them, "make it easy to stop"): every
# start of each final disc undecided at t = 1000 rerun to 1e4, smallest disc first. Each rerun resumes from its file.
# STOP: powershell -File escape-engine/experiments/stop_grey.ps1 (makes the STOP file and ends the running julia).
# Or only `touch output/escape-engine/runs/grey-STOP` to stop after the disc in progress. Remove the STOP file and
# run this again to go on where it stopped. Log: output/escape-engine/runs/grey-all.log.
cd "$(dirname "$0")/.."; R=../output/escape-engine/runs; LOG=$R/grey-all.log; STOP=$R/grey-STOP
one() {   # masses (empty = equal), source, level, output
    [ -f $STOP ] && { date "+stopped before $2 %F %H:%M:%S (STOP file)" >> $LOG; exit 0; }
    date "+$2 rerun started %F %H:%M:%S" >> $LOG
    if [ -n "$1" ]; then MASSES=$1 julia -t 8 --project=. experiments/rerun_long.jl $2 $3 10000 $4 >> $LOG 2>&1
    else julia -t 8 --project=. experiments/rerun_long.jl $2 $3 10000 $4 >> $LOG 2>&1; fi
    date "+$2 rerun ended %H:%M:%S" >> $LOG
}
one 1,1.1,1.21 masses-1-1.1-1.21/base.txt 9  masses-1-1.1-1.21/rerun-level-9-t1e4.txt
one 2,2,1      masses-2-2-1/base.txt      10 masses-2-2-1/rerun-level-10-t1e4.txt
one ""         wedge-double.txt           11 rerun-wedge-double-level-11-t1e4.txt
one 1,1,2      masses-1-1-2/base.txt      11 masses-1-1-2/rerun-level-11-t1e4.txt
[ -f $STOP ] || date "+grey queue finished %F %H:%M:%S" >> $LOG
