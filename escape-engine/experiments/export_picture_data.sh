#!/usr/bin/env bash
# The data behind the equal-mass level-14 map (adaptive-wedge14f), cut down to what the pictures use, as one zip.
#   bash escape-engine/experiments/export_picture_data.sh
#   -> output/escape-engine/export/equal-wedge14f-picture-data.zip
# Per start, six of the runner's 21 fields: L a b outcome body sideways. Everything else (escape time, energies,
# the other stretches, step counts) is left out; the full lines stay in output/escape-engine/runs/.
# The finished-<level>.txt files (cells the rule coloured whole) are copied unchanged.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; runs="$here/../../output/escape-engine/runs"
out="$here/../../output/escape-engine/export"; dir="$out/equal-wedge14f-picture-data"
rm -rf "$dir"; mkdir -p "$dir"
slim() {   # the settings line kept, the column line rewritten, six fields of every complete line
    awk 'NR == 1 && /^#/ { print; print "# L a b outcome body sideways"; next } /^#/ { next } NF >= 21 { print $1, $2, $3, $4, $5, $14 }' "$1" > "$2"
    echo "$(grep -vc '^#' "$1") lines in, $(grep -vc '^#' "$2") out: $(basename "$2")"
}
slim "$runs/wedge-double.txt" "$dir/levels-up-to-11.txt"
for L in 12 13 14; do slim "$runs/adaptive-wedge14f/level-$L.txt" "$dir/level-$L.txt"; done
cp "$runs"/adaptive-wedge14f/finished-1[1-4].txt "$dir/"
cat > "$dir/README.txt" <<'EOF'
Equal-mass free-fall escape map: the wedge at lattice levels up to 11 (uniform) and 12 to 14 (subdivided, with
strand-following; the run adaptive-wedge14f of 2026-11-24). Double precision, Vern9, settings in each file's first line.

levels-up-to-11.txt, level-12.txt, level-13.txt, level-14.txt: one line per start,
    L a b outcome body sideways
  L a b     the start: lattice level L, the point (u, v) = (a, b) * sqrt(2) / 2^L of the disk (the Lambert equal-area
            picture of the shape sphere from the equilateral point; radius sqrt(2)). Names are reduced: a point that
            exists at a coarser level is stored at the coarsest level that has it. The wedge is 0 >= angle >= -60 degrees.
  outcome   escaped | uncertain (stretch passed 1e10: double is not trusted) | undecided (no escape by t = 1000) | failed
  body      the escaping body, 1, 2 or 3; meaningful only when outcome is escaped
  sideways  the sideways stretch at the escape call; P = (sqrt(2) / 2^L) * sideways is what the stretch colouring uses
            (full colour for P <= 0.1, fading to P = 2)
finished-<level>.txt: cells the subdivision rule coloured whole: a b body: a cell of that level, as the engine's refine.jl
names it; picture_adaptive.py shows how it is placed (columns a*s .. a*s+s-1, rows -(b+1)*s .. , s = 2^(14-level)).

Left out of these files: escape time, energies, the other stretches, step counts. Made by
escape-engine/experiments/export_picture_data.sh; drawn by picture_adaptive.py (stretch) and picture_anosova.py.
EOF
( cd "$out" && rm -f equal-wedge14f-picture-data.zip && python -c "import zipfile, os; z = zipfile.ZipFile('equal-wedge14f-picture-data.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=9); [z.write(os.path.join('equal-wedge14f-picture-data', f)) for f in sorted(os.listdir('equal-wedge14f-picture-data'))]; z.close()" )
ls -l "$dir" "$out/equal-wedge14f-picture-data.zip"

# Second stage (2026-12-05): the same data in five zips of under 30 MiB each, the size the chat can carry, with
# `sideways` rounded to 4 significant digits (the colouring uses log P; the rounding moves it by under 0.0001).
# Each zip opens on its own. -> output/escape-engine/export/equal-wedge14f-parts/equal-wedge14f-<k>-of-5.zip
parts="$out/equal-wedge14f-parts"; tmp="$parts/tmp"; rm -rf "$parts"; mkdir -p "$tmp"
round() { awk 'NR <= 2 && /^#/ { print; next } /^#/ { next } { printf "%s %s %s %s %s %.4g\n", $1, $2, $3, $4, $5, $6 }' "$dir/$1.txt" > "$tmp/$1.txt"; }
for f in levels-up-to-11 level-12 level-13 level-14; do round $f; done
n=$(( ($(wc -l < "$tmp/level-14.txt") + 2) / 3 ))
head -2 "$tmp/level-14.txt" > "$tmp/head.txt"
tail -n +3 "$tmp/level-14.txt" | split -l $n -d -a 1 - "$tmp/l14-"
for k in 0 1 2; do cat "$tmp/head.txt" "$tmp/l14-$k" > "$tmp/level-14-part-$((k + 1))-of-3.txt"; done
sed 's/^  sideways  the sideways stretch/  sideways  (rounded to 4 significant digits in this edition) the sideways stretch/' "$dir/README.txt" > "$tmp/README.txt"
echo "This edition comes as five zips; level 14 is in three files, to be read one after another." >> "$tmp/README.txt"
cp "$dir"/finished-1[1-4].txt "$tmp/"
( cd "$tmp" && python - <<'PY'
import zipfile
sets = {1: ["levels-up-to-11.txt", "level-12.txt"], 2: ["level-13.txt"], 3: ["level-14-part-1-of-3.txt"], 4: ["level-14-part-2-of-3.txt"],
        5: ["level-14-part-3-of-3.txt", "finished-11.txt", "finished-12.txt", "finished-13.txt", "finished-14.txt"]}
for k, files in sets.items():
    with zipfile.ZipFile(f"../equal-wedge14f-{k}-of-5.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in ["README.txt"] + files: z.write(f)
PY
)
for f in levels-up-to-11 level-12 level-13; do echo "$(grep -vc '^#' "$tmp/$f.txt") lines: $f"; done
echo "$(cat "$tmp"/level-14-part-*.txt | grep -vc '^#') lines: level-14 in three parts"
rm -rf "$tmp"; ls -l "$parts"
