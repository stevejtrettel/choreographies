# What are the solid black regions of a labelled window that are "undecided" at the end time with small stretch?
#   julia --project=escape-engine escape-engine/experiments/long_time.jl <window name> <sample size> <end time>
# Reads output/escape-engine/experiments/itinerary-<name>.txt, takes the points that are undecided and whose 8
# neighbours are all not escaped, reruns an evenly spaced sample of them with the engine's rule and only the end
# time changed, and writes output/escape-engine/experiments/long_time-<name>.txt:
#   L a b | at the old end time: t, stretch | with the long end time: outcome body t stretch steps Lambda eps E_star seconds
using EscapeEngine, Printf

function main()
    name = ARGS[1]; n = parse(Int, ARGS[2]); tmax = parse(Float64, ARGS[3])
    dir = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")
    rows = Dict{Tuple{Int,Int},Vector{SubString{String}}}(); L = 0
    for line in eachline(joinpath(dir, "itinerary-$name.txt"))
        (isempty(line) || startswith(line, '#')) && continue
        c = split(line); length(c) >= 9 || continue
        L = parse(Int, c[1]); rows[(parse(Int, c[2]), parse(Int, c[3]))] = c
    end
    solid = sort!([k for (k, c) in rows if c[4] == "undecided" &&
                   all(get(rows, (k[1] + i, k[2] + j), c)[4] != "escaped" for i in -1:1 for j in -1:1)])
    pick = solid[round.(Int, range(1, length(solid), length = min(n, length(solid))))]
    println(length(solid), " solid undecided points; running ", length(pick), " to t = ", tmax); flush(stdout)
    M = (1.0, 1.0, 1.0); rule = EscapeRule(tmax = tmax)
    open(joinpath(dir, "long_time-$name.txt"), "w") do io
        println(io, "# rule ", rule, "; columns: L a b old_t old_stretch outcome body t stretch steps Lambda eps E_star seconds")
        for (a, b) in pick
            c = rows[(a, b)]
            y0 = start_state(reduce_name(L, a, b), M, Float64; derivatives = true)
            t1 = time(); r = decide(Vern9Method(), EscapeEngine.carried(y0), M, 1e-12; rule, maxsteps = 100_000_000); dt = time() - t1
            @printf(io, "%d %d %d %s %s %s %d %.4f %.4g %d %.4g %.4g %.6g %.2f\n", L, a, b, c[6], c[7], r.outcome, r.body, r.t, r.stretch,
                    r.steps, r.Λ, r.ε, r.E_star, dt)
            flush(io)
        end
    end
end
main()
