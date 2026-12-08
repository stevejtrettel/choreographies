#!/bin/bash
# Tonight's queue after the mini-island pilot (2026-12-07): the deep zoom on the tiny stable patch the pilot found,
# Steve's context box, then the paper queue again (X2 resumes from its file).
bash slop/escape-run/minisland.sh deep-5e-6-L24 0.000005 24
bash slop/escape-run/minisland.sh box-0.002-L18 0.002 18
rm -f output/escape-engine/runs/regions-STOP
bash slop/escape-run/queue_paper.sh 0
