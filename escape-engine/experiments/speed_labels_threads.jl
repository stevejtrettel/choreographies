# Does watching the syzygies cost anything in the threaded runner? (speed_labels.jl found nothing on one thread.)
# The 2,110 level-6 wedge starts through run_many, without and with extras, twice each in turn, on the threads given.
# Reported: wall time, and the thread time per step summed from the files.
#   julia -t <n> --project=escape-engine escape-engine/experiments/speed_labels_threads.jl
using EscapeEngine, Printf
names = [reduce_name(6, a, b) for a in 1:63 for b in -63:-1 if in_wedge(reduce_name(6, a, b))]
dir = mktempdir()
function go(extras, tag)
    path = joinpath(dir, "$tag.txt"); t = time(); run_many(names, path; extras); wall = time() - t
    _, rows = read_results(path); st = sum(r.steps for r in rows); s = sum(r.seconds for r in rows)
    @printf("%-12s wall %6.1f s   thread time per step %6.2f microseconds   (%d steps)\n", extras ? "labels on" : "labels off", wall, 1e6 * s / st, st)
end
go(false, "warm0"); go(true, "warm1")
println(Threads.nthreads(), " threads:")
for round in 1:2; go(false, "off$round"); go(true, "on$round"); end
