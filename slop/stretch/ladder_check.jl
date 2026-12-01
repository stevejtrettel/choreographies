# Does the double-double ladder converge? Same core (DOP853 + switching Levi-Civita), six starts of the segment,
# levels: Float64 tol 1e-13; Double64 tol 1e-19, 1e-22, 1e-25. Gaps between levels at fixed times, and seconds.
#   julia slop/stretch/ladder_check.jl
include(joinpath(@__DIR__, "..", "trust", "core.jl"))
using Printf
function go()
    system = NBody([1.0, 1.0, 1.0])
    rows = [parse.(Float64, split(l)) for l in eachline(joinpath(@__DIR__, "..", "..", "output", "stretch", "line.txt"))]
    levels = ((Float64, 1e-13), (Double64, 1e-19), (Double64, 1e-22), (Double64, 1e-25))
    times = (10.0, 20.0, 40.0, 80.0)
    # warm-up (compilation)
    for (T, tol) in levels; st = Switcher(system, T, tol); reset!(st, zero(T), T.(rows[1][5:16])); for _ in 1:50; step!(st); end; end
    println("start   t   log10 gap: [f64 1e-13 | dd 1e-19]  [dd 1e-19 | dd 1e-22]  [dd 1e-22 | dd 1e-25]     energy error of dd 1e-25")
    secs = zeros(4); steps = zeros(Int, 4)
    for idx in (0, 500, 1000, 1240, 1500, 2000)
        y0 = rows[idx+1][5:16]
        outs = [zeros(Double64, 12, 4) for _ in levels]; E = zeros(Double64, 4)
        for (li, (T, tol)) in enumerate(levels)
            st = Switcher(system, T, tol); reset!(st, zero(T), T.(y0)); o = zeros(T, 12); t0 = time()
            for (ti, t) in enumerate(times)
                while val(st.tCur) < t; step!(st) == OK || error("step failed"); end
                interpolate!(st, t, o); outs[li][:, ti] .= Double64.(o)
                li == 4 && (E[ti] = energy(system, copy(o)) - energy(system, Double64.(y0)))
            end
            secs[li] += time() - t0; steps[li] += st.accepted
        end
        for (ti, t) in enumerate(times)
            sz = Float64(size3(outs[4][:, ti]))
            gap(a, b) = log10(max(Float64(maximum(abs.(outs[a][1:6, ti] .- outs[b][1:6, ti]))) / sz, 1e-99))
            @printf("%5d %4.0f              %7.2f                  %7.2f                 %7.2f                    %9.1e\n", idx, t, gap(1, 2), gap(2, 3), gap(3, 4), Float64(E[ti]))
        end
    end
    println("seconds for the six starts to t = 80 (one run each):  f64 1e-13: $(round(secs[1], digits=2))   dd 1e-19: $(round(secs[2], digits=1))   dd 1e-22: $(round(secs[3], digits=1))   dd 1e-25: $(round(secs[4], digits=1))")
    println("accepted steps:  $(steps)")
end
go()
