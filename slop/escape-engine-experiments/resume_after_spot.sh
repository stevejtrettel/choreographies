#!/bin/bash
# After the 1:2:4 spot patch: resume the paused 2:3:4 work (disk level 10, its rerun, then the island levels 12-13).
cd "$(dirname "$0")/.."
until grep -q "spot finished" ../output/escape-engine/runs/masses-1-2-4/spot.log 2>/dev/null; do sleep 60; done
bash experiments/queue_2_3_4.sh
bash experiments/queue_2_3_4_island.sh
