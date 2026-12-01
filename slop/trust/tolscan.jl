# Tolerance scan on one start: the signed error of the double run at time t, for many tolerances, projected on the
# direction of the 1e-14 run's error. Reference: Double64 Taylor sides at 1e-28.
#   julia slop/trust/tolscan.jl <id> <t> [n per decade = 12]
include("exp1_lib.jl")
function scan()
    id = parse(Int, ARGS[1]); t = parse(Float64, ARGS[2]); npd = length(ARGS) >= 3 ? parse(Int, ARGS[3]) : 12
    system = NBody([1.0, 1.0, 1.0]); m = system.m
    y0 = [parse.(Float64, split(l)) for l in eachline(joinpath(LB_ROOT, "starts.txt"))][id+1][4:15]
    B = Dense(Ref.Double64, y0, m, 1e-28); at!(B, t)
    sB = Float64(max(Ref.dist(B.u, 1, 2), Ref.dist(B.u, 1, 3), Ref.dist(B.u, 2, 3)))
    function err(tol)
        st = Switcher(system, Float64, tol); reset!(st, 0.0, y0); out = zeros(12)
        while st.tCur < t; step!(st) == OK || return fill(NaN, 6); end
        interpolate!(st, t, out)
        [Float64(Ref.Double64(out[k]) - B.u[k]) / sB for k in 1:6]
    end
    u = err(1e-14); nu = sqrt(sum(abs2, u)); u ./= nu
    println("start $id, t = $t: |error of the 1e-14 run| = $(@sprintf("%.3e", nu)) (relative to size)")
    println("log10(tol)   signed error along that direction / tol     |error| / tol    alignment (cosine)")
    for j in 0:3npd
        lt = -12 - j / npd; tol = 10.0^lt
        e = err(tol); a = sum(e .* u); ne = sqrt(sum(abs2, e))
        @printf("%8.3f     %+12.4e                               %10.3e      %+.4f\n", lt, a / tol, ne / tol, a / ne)
    end
end
scan()
