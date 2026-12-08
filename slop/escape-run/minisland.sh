#!/bin/bash
# The mini-island zoom (Steve 2026-12-07): the fates of every lattice point of one level in a square of D around the
# Newton brake orbit (0.0912107151512, 0.0180702150350): the map to 1000 (uniform_patch.jl on dbox_points.py's list),
# its undecided starts to 1e4 (rerun_long.jl), its chaotic starts free to 2e4 (free_region.jl). Resumable: rerun it.
#   bash slop/escape-run/minisland.sh <name> <r> <level>
# -> runs/masses-2-3-4/minisland/<name>{.txt,-t1e4.txt,-free.txt,-points.txt}; log runs/masses-2-3-4/minisland/log.txt
n=$1; r=$2; L=$3; X=0.0912107151512; Y=0.0180702150350
R=output/escape-engine/runs; D=masses-2-3-4/minisland; mkdir -p $R/$D; LOG=$R/$D/log.txt
J="julia -t 8 --project=compute/studies/escape"; export MASSES=2,3,4
say() { echo "$(date '+%F %H:%M:%S') $*" | tee -a $LOG; }
say "$n: D square ($X, $Y) +- $r, level $L"
box=$(python slop/escape-run/dbox_points.py $X $Y $r $L $R/$D/$n-points.txt | tee -a $LOG | sed -E 's/.*bounding box a (-?[0-9]+)\.\.(-?[0-9]+), b (-?[0-9]+)\.\.(-?[0-9]+).*/\1 \2 \3 \4/')
POINTS=$R/$D/$n-points.txt $J slop/escape-run/uniform_patch.jl $L $box $D/$n.txt 2>&1 | tee -a $LOG
say "$n: rerun to 1e4"; $J slop/escape-run/rerun_long.jl $D/$n.txt $L 10000 $D/$n-t1e4.txt 2>&1 | tee -a $LOG
say "$n: free runs to 2e4"; $J slop/escape-run/free_region.jl 20000 $D/$n-free.txt $D/$n.txt $D/$n-t1e4.txt 2>&1 | tee -a $LOG
say "$n finished"
