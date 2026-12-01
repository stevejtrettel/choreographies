# Is E* steady along a real orbit once a body is leaving?
#
# The 8 pilot starts, double, Vern9 at 1e-12, regularized. Each start is run to 400 end times spread over
# (0, its recorded end time + 40]; the escape quantities of all three bodies are evaluated at each.
# The leaving body k is the one whose pair is bound with the largest Λ at the last sample (none: no row).
# The window, by rule: from the first sample after which, to the end, the pair stays bound, the body keeps
# moving outward and ε ≤ 0.1. Over the window: the spread (largest − smallest) of E*, of E_out + W and of
# E_out, each in units of U_t at the start of the window.
#
#   julia --project=escape-engine escape-engine/experiments/estar_along_runs.jl
#   → output/escape-engine/experiments/estar_along_runs.txt   (summary)
#     output/escape-engine/experiments/estar_along_runs-samples.txt   (every sample)

using EscapeEngine, Printf

const OUT = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")
const MASSES = (1, 1, 1)
const EXTRA = 40.0      # time run past the recorded end, so that a start that had just begun to leave has a window

function main()
    io = open(joinpath(OUT, "estar_along_runs.txt"), "w"); raw = open(joinpath(OUT, "estar_along_runs-samples.txt"), "w")
    say(args...) = (println(args...); println(io, args...); flush(io))
    println(raw, "start t k bound E_out E_pair radial W W_avg U_t eps E_star Lambda")
    starts = [(parse(Int, f[1]), parse(Float64, f[2]), parse(Float64, f[3]), parse(Float64, f[4])) for f in split.(readlines(joinpath(OUT, "pilot_starts.txt")))]
    say("start  end time  body  window from  samples   ε at start → end    Λ at start → end   spread/U_t:  E*      E_out+W    E_out")
    method = Vern9Method(); n = 400
    for (i, u, v, tend) in starts
        y0 = start_state(ExplicitName(u, v), MASSES, Float64)
        times = [(tend + EXTRA) * s / n for s in 1:n]
        Q = [begin
                 r = run_to(method, y0, MASSES, t, 1e-12)
                 r.status === :ok || error("run to $t: $(r.status)")
                 ntuple(k -> escape_quantities(r.y, MASSES, k), 3)
             end for t in times]
        for (t, q3) in zip(times, Q), k in 1:3
            q = q3[k]
            println(raw, i, " ", t, " ", k, " ", q.bound, " ", q.E_out, " ", q.E_pair, " ", q.radial, " ", q.W, " ", q.W_avg, " ", q.U_t, " ", q.ε, " ", q.E_star, " ", q.Λ)
        end
        last = Q[end]
        ks = [k for k in 1:3 if last[k].bound]
        if isempty(ks)
            say(@sprintf("%5d %9.2f   no pair is bound at the end", i, tend)); continue
        end
        k = ks[argmax([last[k].Λ for k in ks])]
        leaving(q) = q.bound && q.radial > 0 && q.ε <= 0.1
        first = n + 1
        for s in n:-1:1
            leaving(Q[s][k]) || break
            first = s
        end
        if first > n - 2
            say(@sprintf("%5d %9.2f   %d   body %d is not leaving by the rule at the end (Λ = %.3g, ε = %.3g, outward speed %.3g)", i, tend, k, k, last[k].Λ, last[k].ε, last[k].radial)); continue
        end
        W = Q[first:n]; U = W[1][k].U_t
        spread(f) = (xs = [f(q[k]) for q in W]; (maximum(xs) - minimum(xs)) / U)
        say(@sprintf("%5d %9.2f   %d   %10.2f   %6d     %.4f → %.5f    %8.2f → %-9.3g   %10.4f %10.4f %10.4f", i, tend, k, times[first], n - first + 1,
            W[1][k].ε, W[end][k].ε, W[1][k].Λ, W[end][k].Λ, spread(q -> q.E_star), spread(q -> q.E_out + q.W), spread(q -> q.E_out)))
    end
    close(io); close(raw)
end
main()
