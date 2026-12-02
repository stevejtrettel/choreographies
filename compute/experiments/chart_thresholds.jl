# The chart-switching thresholds (enter a pair's chart below ρ_in, leave above ρ_out), compared.
# The 2,110 level-6 wedge starts, double with derivatives, tolerance 1e-12, the per-start program with each pair
# of thresholds and with no regularization at all. Cost in integration steps (the machine is shared).
#   julia -t 1 --project=escape-engine escape-engine/experiments/chart_thresholds.jl
#   → output/escape-engine/experiments/chart_thresholds-runs.txt  (one line per start per setting)
using EscapeEngine
M = (1, 1, 1)
names = [reduce_name(6, a, b) for a in 1:63 for b in -63:-1 if in_wedge(reduce_name(6, a, b))]
io = open(joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments", "chart_thresholds-runs.txt"), "w")
println(io, "# setting L a b outcome body t status steps chart_steps legs")
settings = Any[("in 0.02 out 0.04", SwitchingLeviCivita(0.02, 0.04)), ("in 0.05 out 0.1", SwitchingLeviCivita(0.05, 0.1)),
               ("in 0.1 out 0.2", SwitchingLeviCivita(0.1, 0.2)), ("in 0.1 out 0.4", SwitchingLeviCivita(0.1, 0.4)),
               ("in 0.2 out 0.4", SwitchingLeviCivita(0.2, 0.4)), ("in 0.4 out 0.8", SwitchingLeviCivita(0.4, 0.8)),
               ("none", NoRegularization())]
for (label, reg) in settings
    for n in names
        r = try
            decide(Vern9Method(), carried(start_state(n, M, Float64; derivatives = true)), M, 1e-12; regularization = reg, maxsteps = 2_000_000)
        catch err
            (; outcome = :error, body = 0, t = NaN, status = nameof(typeof(err)), steps = 0, chart_steps = 0, legs = 0)
        end
        println(io, replace(label, ' ' => '_'), " ", n.L, " ", n.a, " ", n.b, " ", r.outcome, " ", r.body, " ", r.t, " ", r.status, " ", r.steps, " ", r.chart_steps, " ", r.legs)
    end
    flush(io); println(label, " done")
end
close(io)
