# Which size ratio and energy margin should the escape rule use?
#
# Rule (candidate): body k is called escaped at the first step end where the other two are bound, k is moving
# outward, ε ≤ ε₀ and Λ ≥ K. Every combination of ε₀ ∈ (0.5, 0.3, 0.2, 0.1, 0.05) and K ∈ (1, 2, 5, 10, 20).
#
# Starts: all points of the level-6 lattice in the wedge (2,110), equal masses, double, Vern9 at 1e-12,
# regularized. Each run continues past every candidate's call until the referee fires or t = 1000.
# Referee (NOT COMPARED; a stricter form of the same test): ε ≤ 0.02 and Λ ≥ 20.
# For each candidate and start: the body called and the time; whether that body later turned back (outward
# speed ≤ 0) or its pair came unbound; the largest later change of E* in units of U_t at the call.
#
#   julia --project=escape-engine escape-engine/experiments/escape_rule.jl
#   → output/escape-engine/experiments/escape_rule-starts.txt   one line per start
#     output/escape-engine/experiments/escape_rule.txt          the summary per candidate

using EscapeEngine, Printf

const OUT = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")
include("masses.jl")      # MASSES, TAG, level_names (MASSES=1,1,2 in the environment for other masses)
const RATIOS = (0.5, 0.3, 0.2, 0.1, 0.05)
const MARGINS = (1.0, 2.0, 5.0, 10.0, 20.0)
const TMAX = 1000.0

mutable struct Watch
    body::Vector{Int}; time::Vector{Float64}; Ecall::Vector{Float64}; Ucall::Vector{Float64}
    turned::Vector{Bool}; change::Vector{Float64}
    referee_body::Int; referee_time::Float64
end
Watch() = (n = length(RATIOS) * length(MARGINS); Watch(zeros(Int, n), fill(NaN, n), zeros(n), zeros(n), falses(n), zeros(n), 0, NaN))

function (w::Watch)(t, y)
    q = (escape_quantities(y, MASSES, 1), escape_quantities(y, MASSES, 2), escape_quantities(y, MASSES, 3))
    c = 0
    for ε0 in RATIOS, K in MARGINS
        c += 1
        if w.body[c] == 0
            for k in 1:3
                p = q[k]
                if p.bound && p.radial > 0 && p.ε <= ε0 && p.Λ >= K
                    w.body[c] = k; w.time[c] = t; w.Ecall[c] = p.E_star; w.Ucall[c] = p.U_t
                    break
                end
            end
        else
            p = q[w.body[c]]
            if !p.bound || p.radial <= 0
                w.turned[c] = true
            else
                w.change[c] = max(w.change[c], abs(p.E_star - w.Ecall[c]) / w.Ucall[c])
            end
        end
    end
    for k in 1:3
        p = q[k]
        if p.bound && p.radial > 0 && p.ε <= 0.02 && p.Λ >= 20
            w.referee_body = k; w.referee_time = t
            return true
        end
    end
    false
end

function main()
    mkpath(OUT)
    names = level_names(6)
    println(length(names), " starts"); HAS_MASSES || length(names) == 2110 || error("expected 2,110 starts")
    per = open(joinpath(OUT, "escape_rule-starts$TAG.txt"), "w")
    println(per, "# L a b status t_end steps closest referee_body referee_time, then per candidate (ratio, margin in the order of the script): body time turned change")
    method = Vern9Method(); watches = Watch[]; ends = Float64[]; t0 = time()
    for n in names
        w = Watch()
        r = run_to(method, start_state(n, MASSES, Float64), MASSES, TMAX, 1e-12; observe = w)
        push!(watches, w); push!(ends, r.t)
        print(per, n.L, " ", n.a, " ", n.b, " ", r.status, " ", r.t, " ", r.steps, " ", r.closest, " ", w.referee_body, " ", w.referee_time)
        for c in eachindex(w.body); print(per, " ", w.body[c], " ", w.time[c], " ", Int(w.turned[c]), " ", w.change[c]); end
        println(per)
    end
    close(per)
    elapsed = time() - t0

    io = open(joinpath(OUT, "escape_rule$TAG.txt"), "w")
    say(args...) = (println(args...); println(io, args...))
    decided = count(w -> w.referee_body > 0, watches)
    say(@sprintf("%d starts, %.1f s. Referee fired on %d; %d ran to t = %g without it.", length(names), elapsed, decided, length(names) - decided, TMAX))
    say("ratio  margin   called   wrong body   turned back   referee never fired   mean time of call (referee: mean time)   largest later change of E*")
    c = 0
    for ε0 in RATIOS, K in MARGINS
        c += 1
        called = [w for w in watches if w.body[c] > 0]
        wrong = count(w -> w.referee_body > 0 && w.body[c] != w.referee_body, called)
        turned = count(w -> w.turned[c], called)
        open_ = count(w -> w.referee_body == 0, called)
        both = [w for w in called if w.referee_body > 0]
        say(@sprintf("%5.2f %7.0f %8d %12d %13d %21d %18.1f  (%.1f) %26.3f", ε0, K, length(called), wrong, turned, open_,
            sum(w.time[c] for w in both) / max(1, length(both)), sum(w.referee_time for w in both) / max(1, length(both)),
            maximum(w.change[c] for w in called if !w.turned[c]; init = 0.0)))
    end
    close(io)
end
main()
