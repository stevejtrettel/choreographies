#!/bin/bash
# Paper zoom figures (Steve 2026-12-07). Runs the jobs in runs/paper-jobs.txt in order, rereading the file before
# each job so jobs can be added or reordered while it runs: per job the whole window (uniform_patch.jl), then its
# undecided starts to 1e4 (rerun_long.jl); a job is done once the log has "<name> finished". Waits first for the S2
# rerun (julia pid given as $1) that queue_deeper.sh had started. Idle jobs list: waits for new lines (until STOP).
# Stop: touch runs/regions-STOP, and end the julia tree.
R=output/escape-engine/runs; LOG=$R/zoom-regions.log; STOP=$R/regions-STOP; JOBS=$R/paper-jobs.txt
J="julia -t 8 --project=compute/studies/escape"
say() { date "+$1 %F %H:%M:%S" >> $LOG; }
while tasklist //FI "PID eq $1" 2>/dev/null | grep -q julia; do sleep 30; done
grep -q "S2-1-2-2 finished" $LOG || say "S2-1-2-2 finished"
while true; do
    [ -f $STOP ] && { say "paper queue stopped (STOP file)"; exit 0; }
    job=$(grep -v '^#' $JOBS | while read n m L a0 a1 b0 b1; do [ -n "$n" ] && ! grep -q "^$n finished" $LOG && { echo "$n $m $L $a0 $a1 $b0 $b1"; break; }; done)
    if [ -z "$job" ]; then grep -q "^paper queue idle" $LOG || say "paper queue idle"; sleep 60; continue; fi
    set -- $job; if [ "$2" = equal ]; then unset MASSES; else export MASSES=$2; fi; f=zoom-regions/$1.txt
    say "$1 region (masses $2, level $3, a $4..$5, b $6..$7)"; $J slop/escape-run/uniform_patch.jl $3 $4 $5 $6 $7 $f >> $LOG 2>&1
    [ -f $STOP ] && { say "stopped before $1 rerun"; exit 0; }
    say "$1 rerun to 1e4"; $J slop/escape-run/rerun_long.jl $f $3 10000 zoom-regions/$1-t1e4.txt >> $LOG 2>&1
    say "$1 finished"
done
