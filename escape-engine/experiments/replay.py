# Replay of subdivision rules on uniform data: no new runs.
#   python escape-engine/experiments/replay.py <results file> <coarse level> <fine level>
#   -> printed, and output/escape-engine/experiments/replay-<coarse>-<fine>.txt
#
# The file must hold every wedge point of all levels up to <fine level>. Start: every point of the coarse
# level is computed. A cell is a lattice square of some level; a rule either splits it (its 5 new points of
# the next level are "computed", i.e. looked up) or calls it done. A done cell predicts, for every point of
# the fine level inside it that was not computed: its corners' common class if they agree, else black.
# Classes: 1, 2, 3 = escaped with that body; 0 = black (uncertain, undecided or failed).
#
# Scores at the fine level, over wedge points:
#   computed      points the rule looked up, as a share of all points
#   wrong colour  predicted a body, truth is another body or black
#   missed        predicted black, truth is a body
#   decided found share of truly decided points that end up with the right colour (computed or predicted)
import sys, os, math
import numpy as np

def load(path, F):
    N = 2 ** F
    cls = np.full((N + 1, N + 1), -1, dtype=np.int8)        # index [a, -b] in fine coordinates; -1 = no data
    side = np.zeros((N + 1, N + 1), dtype=np.float64)       # sideways stretch at the end of the run
    tstop = np.zeros((N + 1, N + 1), dtype=np.float64)      # time at which the run stopped
    with open(path, encoding="utf8") as f:
        for line in f:
            if line.startswith("#"):
                continue
            c = line.split()
            if len(c) < 21:
                continue
            l = int(c[0])
            if l > F:
                continue
            s = 2 ** (F - l)
            a, b = int(c[1]) * s, -int(c[2]) * s
            cls[a, b] = int(c[4]) if c[3] == "escaped" else 0
            side[a, b] = float(c[13]) if c[13] != "NaN" else float("inf")
            tstop[a, b] = float(c[5])
    return cls, side, tstop

def in_wedge(a, b, N):                                     # fine coordinates, b given as -b >= 0
    return a > 0 and b > 0 and 3 * a * a > b * b and a * a + b * b < N * N

def replay(cls, side, tstop, C, F, rule):
    N = 2 ** F
    computed = np.zeros_like(cls, dtype=bool)
    s0 = 2 ** (F - C)
    computed[::s0, ::s0] = True
    computed &= cls >= 0
    predicted = np.full_like(cls, -1)                       # -1 = no prediction (computed, or outside)
    active = [(a, b) for a in range(0, N, s0) for b in range(0, N, s0)]
    for level in range(C, F + 1):
        s = 2 ** (F - level)
        spacing = math.sqrt(2.0) / 2 ** level
        nxt = []
        for (a, b) in active:
            corners = [(a, b), (a + s, b), (a, b + s), (a + s, b + s)]
            have = [(x, y) for (x, y) in corners if cls[x, y] >= 0]
            if not have:
                continue
            classes = {int(cls[x, y]) for (x, y) in have}
            if level < F and rule(classes, [side[x, y] for (x, y) in have], [tstop[x, y] for (x, y) in have], spacing, level):
                h = s // 2
                for (x, y) in ((a + h, b), (a, b + h), (a + h, b + h), (a + s, b + h), (a + h, b + s)):
                    if cls[x, y] >= 0:
                        computed[x, y] = True
                nxt += [(a, b), (a + h, b), (a, b + h), (a + h, b + h)]
            else:
                p = classes.pop() if len(classes) == 1 else 0
                block = predicted[a:a + s, b:b + s]         # half-open, so each fine point belongs to one cell
                block[...] = p
        active = nxt
    wedge = cls >= 0
    pred = np.where(computed, cls, predicted)
    pred_ok = wedge & (pred >= 0)
    total = int(wedge.sum()); decided = int((wedge & (cls > 0)).sum())
    unc = wedge & ~computed
    wrong = int((unc & (predicted > 0) & (predicted != cls)).sum())
    wrong_body = int((unc & (predicted > 0) & (cls > 0) & (predicted != cls)).sum())
    missed = int((unc & (predicted == 0) & (cls > 0)).sum())
    found = int((pred_ok & (cls > 0) & (pred == cls)).sum())
    nopred = int((wedge & (pred < 0)).sum())
    return dict(total=total, computed=int((computed & wedge).sum()), wrong=wrong, wrong_body=wrong_body, missed=missed,
                decided=decided, found=found, nopred=nopred)

def rules():
    R = []
    R.append(("A  split when corners disagree", lambda c, sd, ts, h, l: len(c) > 1))
    for X in (0.1, 1.0, 10.0, 100.0):
        R.append((f"B  A, or agreeing bodies with spacing x sideways > {X:g}",
                  lambda c, sd, ts, h, l, X=X: len(c) > 1 or (c != {0} and h * max(sd) > X)))
    R.append(("C1 A, and always split all-black cells", lambda c, sd, ts, h, l: len(c) > 1 or c == {0}))
    for T in (50.0, 100.0, 200.0):
        R.append((f"C2 A, or all-black with a corner that ran past t = {T:g}",
                  lambda c, sd, ts, h, l, T=T: len(c) > 1 or (c == {0} and max(ts) > T)))
    R.append(("D  B(1) and C2(100) together",
              lambda c, sd, ts, h, l: len(c) > 1 or (c != {0} and h * max(sd) > 1.0) or (c == {0} and max(ts) > 100.0)))
    R.append(("U  split everything (the uniform grid)", lambda c, sd, ts, h, l: True))
    return R

def main():
    path, C, F = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    cls, side, tstop = load(path, F)
    N = 2 ** F
    expect = sum(1 for a in range(1, N) for b in range(1, N) if in_wedge(a, b, N)) if F <= 9 else None
    have = int((cls >= 0).sum())
    lines = [f"replay from level {C} to level {F}: {have} wedge points in the file" + (f" (expected {expect})" if expect else "")]
    lines.append(f"truly decided at level {F}: {int((cls > 0).sum())} ({100 * (cls > 0).sum() / max(1, have):.1f}%)")
    lines.append(f"{'rule':<58} {'computed':>9} {'share':>7} {'wrong colour':>13} {'(wrong body)':>13} {'missed':>8} {'decided found':>14}")
    for name, rule in rules():
        r = replay(cls, side, tstop, C, F, rule)
        lines.append(f"{name:<58} {r['computed']:>9} {100 * r['computed'] / r['total']:>6.1f}% {r['wrong']:>13} {r['wrong_body']:>13} {r['missed']:>8} "
                     f"{100 * r['found'] / max(1, r['decided']):>13.2f}%" + (f"   ({r['nopred']} points with no prediction)" if r['nopred'] else ""))
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine", "experiments", f"replay-{C}-{F}.txt")
    open(out, "w", encoding="utf8").write("\n".join(lines) + "\n")
    print("\n".join(lines))

if __name__ == "__main__":
    main()
