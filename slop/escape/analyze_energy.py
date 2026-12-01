# Analysis of slop/escape/energy.jl.   python slop/escape/analyze_energy.py
import statistics as st
LEV = ["1/2", "1/3", "1/5", "1/10", "1/20"]
legs = []
for l in open("output/escape/legs.txt"):
    p = l.split(); snaps = []
    for q in range(5):
        b = p[7 + 8 * q: 15 + 8 * q]
        snaps.append(None if b[0] == "0" else dict(t=float(b[1]), E=float(b[2]), Ep=float(b[3]), R=float(b[4]), W=float(b[5]), Wa=float(b[6]), U=float(b[7])))
    legs.append(dict(i=int(p[0]), k=int(p[1]), out=p[2], t0=float(p[3]), t1=float(p[4]), Rend=float(p[5]), Eend=float(p[6]), s=snaps))
esc = [g for g in legs if g["out"] == "escaped"]; ret = [g for g in legs if g["out"] == "returned"]
print(f"{len(legs)} outgoing legs: {len(esc)} escaped, {len(ret)} returned, {sum(g['out']=='open' for g in legs)} open at t = 3000")
PRED = (("point mass: E_out", lambda s: s["E"]), ("E_out + W now", lambda s: s["E"] + s["W"]), ("E_out + <W>", lambda s: s["E"] + s["Wa"]))
q = lambda v, x: v[min(len(v) - 1, int(x * len(v)))]

print("\n1. Escaped legs: (prediction - final outer energy) in tidal units U, by how hierarchical the system was")
for li, lev in enumerate(LEV):
    print(f"   pair's largest separation / distance <= {lev}")
    for name, f in PRED:
        v = sorted(abs(f(g["s"][li]) - g["Eend"]) / g["s"][li]["U"] for g in esc if g["s"][li])
        print(f"      {name:18s} n={len(v)}  median {st.median(v):.4f}  90% {q(v,.9):.4f}  99% {q(v,.99):.4f}  max {v[-1]:.4f}")
    u = sorted(g["s"][li]["U"] / g["Eend"] for g in esc if g["s"][li])
    print(f"      (tidal unit / final energy: median {st.median(u):.2e}, 99% {q(u,.99):.2e}, max {u[-1]:.2e})")

print("\n2. Sign test on all finished legs: prediction > 0 should mean escape, < 0 should mean return")
for li, lev in enumerate(LEV):
    print(f"   at <= {lev}")
    for name, f in PRED:
        n = 0; wrong = []
        for g in esc + ret:
            s = g["s"][li]
            if not s: continue
            n += 1; lam = f(s) / s["U"]
            if (lam > 0) != (g["out"] == "escaped"): wrong.append(abs(lam))
        wrong.sort()
        print(f"      {name:18s} legs {n:6d}  wrong sign {len(wrong):4d}  largest |prediction| / U among the wrong: {wrong[-1] if wrong else 0:.3f}")

print("\n3. With E_out + <W> at <= 1/10: how many legs are decided at each required margin K (|prediction| > K U), and how many of those are wrong")
li = 3
for K in (0, 0.5, 1, 2, 5, 10):
    dec = 0; bad = 0; tot = 0
    for g in esc + ret:
        s = g["s"][li]
        if not s: continue
        tot += 1; lam = (s["E"] + s["Wa"]) / s["U"]
        if abs(lam) > K:
            dec += 1; bad += (lam > 0) != (g["out"] == "escaped")
    print(f"   K = {K:4}: decided {dec} of {tot} ({100*dec/tot:.1f}%), wrong {bad}")
print("   same, for escaped legs only (the ones that set the picture):")
for K in (0, 1, 2, 5, 10, 100):
    v = [(g["s"][li]["E"] + g["s"][li]["Wa"]) / g["s"][li]["U"] for g in esc if g["s"][li]]
    print(f"   K = {K:4}: {sum(x > K for x in v)} of {len(v)} escaped legs already decided at <= 1/10")
