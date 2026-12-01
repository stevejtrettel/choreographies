# Replay of subdivision rules, scored by the RESOLVED structure they find (no new runs).
#   python escape-engine/experiments/replay2.py <results file> <coarse level> <fine level>
#   -> printed, and output/escape-engine/experiments/replay2-<coarse>-<fine>.txt
# As replay.py (cells, splitting, prediction inside done cells), with:
#   resolved point (truth) = decided at the fine level with all 4 fine-grid neighbours in the wedge decided
#                            with the same body
#   P of a corner = (spacing of the cell's level) x (its sideways stretch); defined for decided corners
# Rules:
#   A      split when corners disagree
#   E(m)   split when some decided corner has 0.1 <= P < 0.1 x m x 2^(levels left), i.e. its strip should
#          resolve within the levels left (m is a safety factor), or when corners disagree and one of them
#          is already resolved (P < 0.1)
#   U      split everything
# Scores: points computed (share of the uniform grid); resolved found = share of truly resolved fine points
# that end up with the right colour (computed, or predicted by a done cell); wrong colour = predicted a body
# where the truth is another body or black.
import sys, os, math
import numpy as np

def load(path, F):
    N = 2 ** F
    cls = np.full((N + 1, N + 1), -1, dtype=np.int8); side = np.full((N + 1, N + 1), np.inf)
    for line in open(path, encoding="utf8"):
        if line.startswith("#"): continue
        c = line.split()
        if len(c) < 21 or int(c[0]) > F: continue
        s = 2 ** (F - int(c[0])); a, b = int(c[1]) * s, -int(c[2]) * s
        cls[a, b] = int(c[4]) if c[3] == "escaped" else 0
        if c[13] != "NaN": side[a, b] = float(c[13])
    return cls, side

def resolved_mask(cls):
    dec = cls > 0; ok = dec.copy()
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nb = np.full_like(cls, -1)
        xs = slice(max(0, dx), cls.shape[0] + min(0, dx)); xd = slice(max(0, -dx), cls.shape[0] + min(0, -dx))
        ys = slice(max(0, dy), cls.shape[1] + min(0, dy)); yd = slice(max(0, -dy), cls.shape[1] + min(0, -dy))
        nb[xd, yd] = cls[xs, ys]
        ok &= (nb == cls) | (nb < 0)
    return ok

def replay(cls, side, C, F, rule):
    N = 2 ** F
    computed = np.zeros_like(cls, dtype=bool); s0 = 2 ** (F - C)
    computed[::s0, ::s0] = True; computed &= cls >= 0
    predicted = np.full_like(cls, -1)
    active = [(a, b) for a in range(0, N, s0) for b in range(0, N, s0)]
    for level in range(C, F + 1):
        s = 2 ** (F - level); h = math.sqrt(2.0) / 2 ** level; nxt = []
        for (a, b) in active:
            have = [(x, y) for (x, y) in ((a, b), (a + s, b), (a, b + s), (a + s, b + s)) if cls[x, y] >= 0]
            if not have: continue
            cl = [int(cls[x, y]) for (x, y) in have]; P = [h * side[x, y] for (x, y) in have]
            if level < F and rule(cl, P, F - level):
                hf = s // 2
                for (x, y) in ((a + hf, b), (a, b + hf), (a + hf, b + hf), (a + s, b + hf), (a + hf, b + s)):
                    if cls[x, y] >= 0: computed[x, y] = True
                nxt += [(a, b), (a + hf, b), (a, b + hf), (a + hf, b + hf)]
            else:
                predicted[a:a + s, b:b + s] = cl[0] if len(set(cl)) == 1 else 0
        active = nxt
    wedge = cls >= 0
    final = np.where(computed, cls, predicted)
    res = resolved_mask(cls)
    return dict(total=int(wedge.sum()), computed=int((computed & wedge).sum()), resolved=int(res.sum()),
                found=int((res & (final == cls)).sum()),
                wrong=int((wedge & ~computed & (predicted > 0) & (predicted != cls)).sum()),
                decided=int((cls > 0).sum()), dfound=int((wedge & (cls > 0) & (final == cls)).sum()))

def rule_A(cl, P, left): return len(set(cl)) > 1
def rule_U(cl, P, left): return True
def rule_E(m):
    def r(cl, P, left):
        dec = [p for c, p in zip(cl, P) if c > 0]
        if any(0.1 <= p < 0.1 * m * 2 ** left for p in dec): return True
        return len(set(cl)) > 1 and any(p < 0.1 for p in dec)
    return r

def main():
    path, C, F = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    cls, side = load(path, F)
    out = [f"replay from level {C} to level {F}: {int((cls >= 0).sum())} wedge points; decided {int((cls > 0).sum())}; resolved at level {F}: {int(resolved_mask(cls).sum())} "
           f"({100 * resolved_mask(cls).sum() / (cls >= 0).sum():.1f}% of the wedge)"]
    out.append(f"{'rule':<34} {'computed':>9} {'share':>7} {'resolved found':>15} {'decided found':>14} {'wrong colour':>13}   resolved points found per 1000 computed")
    rules = [("A   corners disagree", rule_A)] + [(f"E({m:g}) strip resolvable, factor {m:g}", rule_E(m)) for m in (0.5, 1, 2, 4, 8, 32)] + [("U   everything", rule_U)]
    for name, rule in rules:
        r = replay(cls, side, C, F, rule)
        out.append(f"{name:<34} {r['computed']:>9} {100 * r['computed'] / r['total']:>6.1f}% {100 * r['found'] / max(1, r['resolved']):>14.1f}% "
                   f"{100 * r['dfound'] / max(1, r['decided']):>13.1f}% {r['wrong']:>13}   {1000 * r['found'] / r['computed']:.0f}")
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine", "experiments", f"replay2-{C}-{F}.txt"), "w", encoding="utf8").write("\n".join(out) + "\n")
    print("\n".join(out))
main()
