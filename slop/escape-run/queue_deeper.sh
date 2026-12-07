#!/bin/bash
# 2026-12-07 afternoon (Steve picked one frame inside each of the night regions S and X in the zoom picker):
# the frame at 8x / 16x the region's resolution, then its undecided starts rerun to 1e4. Pilots (2,000 starts) ran
# by hand: S2 4.46 ms, 2.3% undecided; X2 4.27 ms, 2.0% undecided.
#   S2: 1:2:2 (run as 2,2,1) level 16, a -23800..-22864, b -25400..-24072 (944 x 1336, 1.26 M)
#   X2: 2:3:4 level 17, a -45232..-44000, b 7280..8960 (1248 x 1696, 2.12 M)
# Log runs/zoom-regions.log. Stop: touch output/escape-engine/runs/regions-STOP; end the julia tree too.
R=output/escape-engine/runs; LOG=$R/zoom-regions.log; STOP=$R/regions-STOP; J="julia -t 8 --project=compute/studies/escape"
say() { date "+$1 %F %H:%M:%S" >> $LOG; }
stop() { [ -f $STOP ] && { say "stopped before $1 (STOP file)"; exit 0; }; }
region() {   # name masses level a0 a1 b0 b1
    stop "$1"; f=zoom-regions/$1.txt; export MASSES=$2
    say "$1 region (level $3, a $4..$5, b $6..$7)"; $J slop/escape-run/uniform_patch.jl $3 $4 $5 $6 $7 $f >> $LOG 2>&1
    stop "$1 rerun"; say "$1 rerun to 1e4"; $J slop/escape-run/rerun_long.jl $f $3 10000 zoom-regions/$1-t1e4.txt >> $LOG 2>&1
}
rm -f $STOP
region S2-1-2-2  2,2,1  16 -23800 -22864 -25400 -24072
region X2-2-3-4  2,3,4  17 -45232 -44000   7280   8960
say "deeper finished"
