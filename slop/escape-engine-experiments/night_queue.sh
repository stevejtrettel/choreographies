#!/bin/bash
# The queue for the night of 2026-11-24, in the order agreed with Steve after the machine was found to be running
# at about 40% of its daytime rate (so only about four tiles fit by 14:00): a spread across mass ratios first.
#   bash slop/escape-engine-experiments/night_queue.sh <file to watch> <line to wait for>
# Equal-mass tiles (128 x 128 level-11 cells): uniform level-14 base, one go to 16. Tiles at other masses (256 x 256
# cells): uniform level-13 base, one go to 15, the same picture size. All with factor 16, strand-following, labels.
# Then the uniform maps brought up in resolution. Progress is appended to output/escape-engine/runs/night-queue.log.
# Everything resumes from its files: after an interruption, run the same command again.
cd "$(dirname "$0")/.."; LOG=../output/escape-engine/runs/night-queue.log
until grep -q "$2" "$1" 2>/dev/null; do sleep 30; done
date "+queue started %H:%M:%S" >> $LOG
eq() { EXTRAS=1 bash escape-engine-experiments/zoom_tiles.sh 14 16 16 "$@" >> $LOG 2>&1; }
other() { m=$1; shift; MASSES=$m EXTRAS=1 bash escape-engine-experiments/zoom_tiles.sh 13 15 16 "$@" >> $LOG 2>&1; }
other 2,2,1 221-F3 -766 -510 -770 -514
other 1,1.1,1.21 1121-M6 1028 1284 508 764
eq D4 384 512 -512 -384
eq F6 640 768 -768 -640
other 2,2,1 221-M4 1026 1282 -1026 -770
other 1,1.1,1.21 1121-L12 772 1028 -1028 -772
eq D3 384 512 -384 -256
eq M6 1536 1664 -768 -640
for job in "2,2,1 11" "1,2,4 10" "1,1.1,1.21 10" "1,2,4 11" "1,1.1,1.21 11"; do set -- $job
  date "+masses $1 uniform level $2 started %H:%M:%S" >> $LOG
  MASSES=$1 julia -t 16 --project=../compute escape-engine-experiments/wedge_levels.jl $2 2>&1 | tail -1 | cut -c1-200 >> $LOG
done
date "+queue finished %H:%M:%S" >> $LOG
