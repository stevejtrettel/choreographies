# Checks of slop/trust/core.jl.
#   1. With T = Float64 it reproduces output/langbench/jl-exact.txt (itself bit-identical to the JS) on all starts.
#   2. With T = Dual the values equal the Float64 run bit for bit, and the tangent equals a finite difference
#      of two Float64 runs.
#
#   julia slop/trust/check.jl

include("core.jl")

const CHECK_DT = 0.05; const DIVERGE = 1e-3; const T_MAX = 1000.0; const MAX_STEPS = 2_000_000

function classify(system::NBody, y0::Vector{Float64})
    masses = system.m; L0 = size3(y0)
    sts = map(tol -> (st = Switcher(system, Float64, tol); reset!(st, 0.0, y0); st), (1e-13, 1e-14))
    outs = (zeros(12), zeros(12)); body = [-1, -1]; steps = [0, 0]
    tDiv = -1.0; code = 6; t = CHECK_DT; failed = false
    while t <= T_MAX + 1e-9
        for idx in 1:2
            st = sts[idx]
            while st.tCur < t
                if step!(st) != OK; failed = true; break; end
                steps[idx] += 1
                if steps[idx] > MAX_STEPS; failed = true; break; end
            end
            failed && break
            interpolate!(st, t, outs[idx])
            body[idx] < 0 && (body[idx] = escapedBody(outs[idx], masses, L0))
        end
        if failed; code = 5; break; end
        e = 0.0
        for k in 1:6; e = max(e, abs(outs[1][k] - outs[2][k])); end
        (tDiv < 0 && e > DIVERGE * size3(outs[2])) && (tDiv = t)
        if tDiv >= 0; code = 3; break; end
        if body[1] >= 0 && body[2] >= 0; code = body[1] == body[2] ? body[1] : 4; break; end
        t += CHECK_DT
    end
    (code, t, tDiv, body[1], steps[1], steps[2], sts[1].evaluations + sts[2].evaluations, outs[1])
end

function main()
    system = NBody([1.0, 1.0, 1.0])
    starts = [parse.(Float64, split(l)) for l in eachline(joinpath(LB_ROOT, "starts.txt"))]
    ref = [parse.(Float64, split(l)) for l in eachline(joinpath(LB_ROOT, "jl-exact.txt"))]
    same = 0
    for (s, r) in zip(starts, ref)
        c = classify(system, s[4:15])
        got = vcat(Float64[c[1], c[2], c[3], c[4], c[5], c[6], c[7]], c[8])
        same += got == vcat(r[2:8], r[10:21])
    end
    println("1. Float64 core vs langbench jl-exact: identical on $same of $(length(starts)) starts (code, t, tDiv, body, steps, evaluations, final state)")

    # 2. Dual: values and tangent, at t = 5, 20, 40 on the first 40 starts.
    nval = 0; ntot = 0; worst = Dict(5.0 => 0.0, 20.0 => 0.0, 40.0 => 0.0)
    for s in starts[1:40]
        y0 = s[4:15]; L0 = size3(y0)
        dir = [sin(1.7k + s[1]) for k in 1:12]; dir[7:12] .= 0; dir ./= sqrt(sum(abs2, dir))
        h = 1e-7 * L0
        mk(T, y) = (st = Switcher(system, T, 1e-13); reset!(st, zero(T), y); st)
        a = mk(Float64, y0); p = mk(Float64, y0 .+ h .* dir); m = mk(Float64, y0 .- h .* dir)
        d = mk(Dual{1}, [Dual(y0[k], dir[k]) for k in 1:12])
        oa = zeros(12); op = zeros(12); om = zeros(12); od = zeros(Dual{1}, 12)
        for t in (5.0, 20.0, 40.0)
            ok = true
            for (st, o) in ((a, oa), (p, op), (m, om), (d, od))
                while val(st.tCur) < t; step!(st) == OK || (ok = false; break); end
                ok && interpolate!(st, t, o)
            end
            ok || break
            ntot += 1; nval += all(val(od[k]) == oa[k] for k in 1:12)
            fd = [(op[k] - om[k]) / (2h) for k in 1:6]; tg = [od[k].d[1] for k in 1:6]
            rel = sqrt(sum(abs2, fd .- tg)) / sqrt(sum(abs2, tg))
            # Only where the finite difference is still linear: displacement well below the size.
            sqrt(sum(abs2, tg)) * h < 1e-3 * L0 && (worst[t] = max(worst[t], rel))
        end
    end
    println("2. Dual values equal the Float64 run bit for bit at $nval of $ntot (start, time) checks")
    for t in (5.0, 20.0, 40.0); println("   tangent vs central finite difference at t = $t: worst relative difference $(worst[t])"); end
end
main()
