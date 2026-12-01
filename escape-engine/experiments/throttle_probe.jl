# Is the machine slowing under sustained load? The 2,110 level-6 wedge starts through the runner, over and over,
# on the threads given; the wall time of each round. A steady machine gives the same time every round.
#   julia -t <n> --project=escape-engine escape-engine/experiments/throttle_probe.jl <rounds>
using EscapeEngine, Printf, Dates
names = [reduce_name(6, a, b) for a in 1:63 for b in -63:-1 if in_wedge(reduce_name(6, a, b))]
dir = mktempdir(); run_many(names, joinpath(dir, "warm.txt"))
t0 = time()
for r in 1:parse(Int, ARGS[1])
    t = time(); run_many(names, joinpath(dir, "r$r.txt")); w = time() - t
    @printf("%s  round %2d after %4.0f s of load: %5.2f s  (%.0f starts per minute)\n", Dates.format(now(), "HH:MM:SS"), r, time() - t0, w, 60 * length(names) / w); flush(stdout)
end
