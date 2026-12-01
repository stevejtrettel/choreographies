# From output/stretch/runs.txt: (1) contiguous resolved stretches of the segment ("strips"), (2) the stretch
# distribution at its reliable end.   python slop/stretch/strips.py
import math
rows=[]
for l in open("output/stretch/runs.txt"):
    p=l.split(); rows.append(dict(i=int(p[0]),s=float(p[1]),body=int(p[3]),t=float(p[4]),g=float(p[5])))
N=len(rows); h=rows[1]["s"]-rows[0]["s"]
print("1. Contiguous stretches where every adjacent pair has both starts escaped, the same body, and spacing*stretch < 0.1")
runs=[]; cur=None
for i in range(N-1):
    a,b=rows[i],rows[i+1]
    ok=a["body"]>=0 and b["body"]>=0 and a["body"]==b["body"] and h*max(a["g"],b["g"])<0.1
    if ok:
        if cur is None: cur=[i,i+1]
        else: cur[1]=i+1
    else:
        if cur: runs.append(cur); cur=None
if cur: runs.append(cur)
print(f"   {len(runs)} stretches covering {sum(b-a for a,b in runs)} of {N-1} intervals")
print("   first  last  intervals  body  escape time (min..max)   stretch (min..max)")
for a,b in runs:
    seg=rows[a:b+1]
    print(f"   {a:5d} {b:5d} {b-a:6d}     {seg[0]['body']+1}     {min(r['t'] for r in seg):7.2f} .. {max(r['t'] for r in seg):7.2f}     {min(r['g'] for r in seg):8.1f} .. {max(r['g'] for r in seg):8.1f}")
viol=sum(1 for i in range(N-1) if rows[i]["body"]>=0 and rows[i+1]["body"]>=0 and h*max(rows[i]["g"],rows[i+1]["g"])<0.1 and rows[i]["body"]!=rows[i+1]["body"])
print(f"   adjacent pairs with spacing*stretch < 0.1 but different bodies: {viol}")
print("\n2. Fraction of all starts NOT (escaped with stretch at detection < G), and the local power-law exponent")
prev=None
for k2 in range(3,25):
    G=10**(k2/2); U=1-sum(1 for r in rows if r["body"]>=0 and r["g"]<G)/N
    ex="" if prev is None else f"   exponent {math.log(prev[1]/U)/math.log(G/prev[0]):.3f}"
    print(f"   G = 1e{k2/2:4.1f}: {100*U:5.1f}%{ex}"); prev=(G,U)
print("\n3. Escape time against stretch at detection (escaped starts): median and range of log10(stretch) by escape time")
bins={}
for r in rows:
    if r["body"]<0: continue
    bins.setdefault(min(int(r["t"]//20)*20,300),[]).append(math.log10(r["g"]))
for b in sorted(bins):
    v=sorted(bins[b]); print(f"   t in [{b:3d},{b+20:3d}{')' if b<300 else '+'}: {len(v):4d} starts   log10 stretch: min {v[0]:5.1f}  median {v[len(v)//2]:5.1f}  max {v[-1]:5.1f}")
