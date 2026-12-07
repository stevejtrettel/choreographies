#!/bin/bash
# The night of 2026-12-07 (Steve: five regions to see in more detail, chosen in the zoom picker; he looks in the
# morning and picks one or two to take deeper). Waits for queue_level10.sh, then:
#  1. the starts the old start check refused (error lines, fixed in levicivita.jl 2026-12-07) in the level-10 discs
#     1:2:4 and 1:1.1:1.21: error lines removed, rerun (run_many resumes), then their undecided rerun to 1e4;
#  2. per region a pilot of 2,000 random starts (SAMPLE; own file, timing only), then the whole region at its level,
#     then its starts undecided at t = 1000 rerun to 1e4.
# Regions, windows at the run level (the picker's frames scaled up), smallest first:
#   equal E3 level 15, 1:2:2 swirls level 13 (run as 2,2,1), equal E2 level 15, 2:3:4 saddle level 13, equal E1 level 15.
# Output runs/zoom-regions/<name>.txt, <name>-t1e4.txt, pilot-<name>.txt. Log runs/zoom-regions.log.
# Stop: touch output/escape-engine/runs/regions-STOP (stops before the next step); end the julia tree too.
R=output/escape-engine/runs; LOG=$R/zoom-regions.log; STOP=$R/regions-STOP; J="julia -t 8 --project=compute/studies/escape"
say() { date "+$1 %F %H:%M:%S" >> $LOG; }
stop() { [ -f $STOP ] && { say "stopped before $1 (STOP file)"; exit 0; }; }
until grep -q "level-10 queue finished\|stopped before" $R/level10.log; do sleep 60; done
for m in 1,2,4 1,1.1,1.21; do
    d=masses-$(echo $m | tr , -); stop "repair $d"; say "repair $d: removing $(grep -c ' error ' $R/$d/level-10.txt) error lines"
    grep -v ' error ' $R/$d/level-10.txt > $R/$d/level-10.tmp && mv $R/$d/level-10.tmp $R/$d/level-10.txt
    MASSES=$m $J slop/escape-run/disc_level.jl 10 $d/level-10.txt >> $LOG 2>&1
    MASSES=$m $J slop/escape-run/rerun_long.jl $d/level-10.txt 10 10000 $d/rerun-level-10-t1e4.txt >> $LOG 2>&1
done
region() {   # name masses(empty = equal) level a0 a1 b0 b1
    stop "$1"; f=zoom-regions/$1.txt
    if [ -n "$2" ]; then export MASSES=$2; else unset MASSES; fi
    say "$1 pilot (level $3)"; SAMPLE=2000 $J slop/escape-run/uniform_patch.jl $3 $4 $5 $6 $7 zoom-regions/pilot-$1.txt >> $LOG 2>&1
    stop "$1"; say "$1 region (level $3, a $4..$5, b $6..$7)"; $J slop/escape-run/uniform_patch.jl $3 $4 $5 $6 $7 $f >> $LOG 2>&1
    stop "$1 rerun"; say "$1 rerun to 1e4"; $J slop/escape-run/rerun_long.jl $f $3 10000 zoom-regions/$1-t1e4.txt >> $LOG 2>&1
}
region E3-equal      ""     15 17162 18248  -6060  -4678
region S-1-2-2       2,2,1  13 -3312 -2184  -3672  -2256
region E2-equal      ""     15  9442 10724 -14260 -12802
region X-2-3-4       2,3,4  13 -3384 -1960    -72   1488
region E1-equal      ""     15 21124 22582 -11930 -10164
say "regions finished"
