# Keep only the points an adaptive run asked for (when its level files were seeded with more).
#   python escape-engine/experiments/used_points.py <run directory> <base level> <target level>
#   -> <run directory>-used/ : level-<L>.txt with only the 5 new points of each split cell of level L-1, and the
#      run's finished-*.txt files. Prints the number of points kept.
import sys, os, shutil
src, base, target = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); dst = src + "-used"; os.makedirs(dst, exist_ok=True); total = 0
for l in range(base + 1, target + 1):
    used = set()
    for line in open(os.path.join(src, f"split-{l - 1}.txt")):
        a, c = map(int, line.split()); A, B = 2 * a, 2 * c
        used |= {(A + 1, B), (A, B + 1), (A + 1, B + 1), (A + 2, B + 1), (A + 1, B + 2)}
    with open(os.path.join(src, f"level-{l}.txt"), encoding="utf8") as f, open(os.path.join(dst, f"level-{l}.txt"), "w", encoding="utf8", newline="\n") as o:
        for line in f:
            if line.startswith("#"): o.write(line); continue
            c = line.split(None, 3)
            if len(c) < 4: continue
            L = int(c[0])
            if L > l: continue
            s = 2 ** (l - L)
            if (int(c[1]) * s, int(c[2]) * s) in used: o.write(line); total += 1
for l in range(base, target + 1):
    p = os.path.join(src, f"finished-{l}.txt")
    if os.path.exists(p): shutil.copy(p, dst)
print(total)
