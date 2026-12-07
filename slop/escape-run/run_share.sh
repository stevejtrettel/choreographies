#!/bin/bash
# One machine's share of the 2:3:4 island-A run, all stages in order (2026-12-06 hand-off; HANDOFF.md).
#   bash slop/escape-run/run_share.sh <i> <n> <threads>
# Machine i of n (i = 0 .. n-1) takes the tiles k with k mod n == i, and runs on them:
#   1. island_sweep.jl   level-15 starts to t = 1000, every undecided start rerun to t = 1e4
#   2. sweep_free.jl     every chaotic (stretch-limit) start run on without the limit to t = 2e4
#   3. sweep_freq.jl     frequencies at 2,000 crossings of every start undecided at t = 1000
# Everything resumes from its files: after a stop, a crash or a restart, run the same command again.
# To stop: create output/escape-engine/runs/sweep-STOP (each stage stops at its next tile boundary; this script then
# exits). To go on: delete that file and run the same command again.
set -e
cd "$(dirname "$0")/../.."
export MASSES=2,3,4 SWEEP_SHARE="$1/$2"
J="julia -t $3 --project=compute/studies/escape"
STOP=output/escape-engine/runs/sweep-STOP
stopped() { [ -f "$STOP" ] && { echo "STOP file found: stopping (delete $STOP and rerun to go on)"; exit 0; } || true; }
stopped; $J slop/escape-run/island_sweep.jl 0 155
stopped; $J slop/escape-run/sweep_free.jl 20000 0 155
stopped; $J slop/escape-run/sweep_freq.jl 0 155
echo "share $1/$2: all stages finished $(date)"
