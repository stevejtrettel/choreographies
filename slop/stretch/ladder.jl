# Ladder experiment: where does the double run stop being right, as a function of its stretch?
# Each start of output/stretch/line.txt is advanced together at three levels of the same code
# (DOP853 + switching Levi-Civita, slop/trust/core.jl):
#   P   Float64, tol 1e-13, carrying the derivative along the segment (stretch)
#   D   Double64, tol 1e-22
#   D2  Double64, tol 1e-25
# Gaps (max position difference / size, at every check, 0.05): g12 = |P − D| is P's error if D is far more
# accurate; g23 = |D − D2| is D's error if D2 is far more accurate (the ladder check shows a factor ~1000).
# Stop: D and D2 have both fired the escape test; or g23 > 1e-3 (the ladder itself is exhausted); or t = 1000;
# or a D/D2 step fails.
#
#   julia slop/stretch/ladder.jl <k> <n>      starts with index ≡ k mod n → output/stretch/ladder-<k>.txt
#
# Line: i s stop tEnd | failP bodyP tDetP gDetP EP dEP | bodyD tDetD | bodyD2 tDetD2 |
#       g12 g23 at P's detection | g12 g23 at D's detection | max g23 so far at D's detection |
#       first times g12 exceeds 1e-12 … 1e-1 (12 values, −1 = never) | stretch at those times (12 values)

include(joinpath(@__DIR__, "..", "trust", "core.jl"))
const OUT = joinpath(@__DIR__, "..", "..", "output", "stretch")
const CHECK_DT = 0.05; const T_MAX = 1000.0
const TH = [10.0^-k for k in 12:-1:1]

function eout(y, m, k)
    i = (k + 1) % 3; j = (k + 2) % 3; mi = m[i+1]; mj = m[j+1]; mk = m[k+1]; Mij = mi + mj
    Rx = y[2k+1] - (mi * y[2i+1] + mj * y[2j+1]) / Mij; Ry = y[2k+2] - (mi * y[2i+2] + mj * y[2j+2]) / Mij
    Vx = y[6+2k+1] - (mi * y[6+2i+1] + mj * y[6+2j+1]) / Mij; Vy = y[6+2k+2] - (mi * y[6+2i+2] + mj * y[6+2j+2]) / Mij
    mu = (mk * Mij) / (mk + Mij)
    0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / hyp(Rx, Ry)
end

function one(system::NBody, y0::Vector{Float64}, dy0::Vector{Float64})
    m = system.m; L0 = size3(y0)
    P = Switcher(system, Dual{1}, 1e-13); reset!(P, zero(Dual{1}), [Dual(y0[k], dy0[k]) for k in 1:12])
    D = Switcher(system, Double64, 1e-22); reset!(D, zero(Double64), Double64.(y0))
    D2 = Switcher(system, Double64, 1e-25); reset!(D2, zero(Double64), Double64.(y0))
    oP = zeros(Dual{1}, 12); oD = zeros(Double64, 12); oD2 = zeros(Double64, 12); yP = zeros(12); yD = zeros(12); yD2 = zeros(12)
    failP = 0; bodyP = -1; tDetP = -1.0; gDetP = -1.0; EP = 0.0; dEP = 0.0
    bodyD = -1; tDetD = -1.0; bodyD2 = -1; tDetD2 = -1.0
    atP = (-1.0, -1.0); atD = (-1.0, -1.0); max23 = 0.0; max23AtD = -1.0
    tc = fill(-1.0, 12); gc = fill(-1.0, 12)
    stop = "tmax"; t = CHECK_DT
    while t <= T_MAX + 1e-9
        ok = true
        for st in (D, D2)
            while val(st.tCur) < t
                if step!(st) != OK; ok = false; break; end
            end
            ok || break
        end
        if !ok; stop = "dd-failed"; break; end
        interpolate!(D, t, oD); interpolate!(D2, t, oD2)
        for k in 1:12; yD[k] = Float64(oD[k]); yD2[k] = Float64(oD2[k]); end
        sz = size3(yD)
        g23 = 0.0; for k in 1:6; g23 = max(g23, Float64(abs(oD[k] - oD2[k]))); end; g23 /= sz
        max23 = max(max23, g23)
        g12 = -1.0; g = -1.0
        if failP == 0
            while val(P.tCur) < t
                if step!(P) != OK; failP = 1; break; end
            end
            if failP == 0
                interpolate!(P, t, oP)
                g12 = 0.0; g = 0.0
                for k in 1:6; g12 = max(g12, Float64(abs(Double64(oP[k].v) - oD[k]))); g = max(g, abs(oP[k].d[1])); end
                g12 /= sz; g /= sz
                for k in 1:12; yP[k] = oP[k].v; end
                for q in 1:12; (tc[q] < 0 && g12 > TH[q]) && (tc[q] = t; gc[q] = g); end
                if bodyP < 0
                    b = escapedBody(yP, m, L0)
                    if b >= 0
                        e = eout(oP, m, b); bodyP = b; tDetP = t; gDetP = g; EP = e.v; dEP = e.d[1]; atP = (g12, g23)
                    end
                end
            end
        end
        if bodyD < 0
            b = escapedBody(yD, m, L0)
            b >= 0 && (bodyD = b; tDetD = t; atD = (g12, g23); max23AtD = max23)
        end
        if bodyD2 < 0
            b = escapedBody(yD2, m, L0)
            b >= 0 && (bodyD2 = b; tDetD2 = t)
        end
        if bodyD >= 0 && bodyD2 >= 0; stop = "both-detected"; break; end
        if g23 > 1e-3; stop = "ladder-exhausted"; break; end
        t += CHECK_DT
    end
    (stop, t, failP, bodyP, tDetP, gDetP, EP, dEP, bodyD, tDetD, bodyD2, tDetD2, atP[1], atP[2], atD[1], atD[2], max23AtD, tc, gc)
end

function main()
    k = parse(Int, ARGS[1]); n = parse(Int, ARGS[2])
    system = NBody([1.0, 1.0, 1.0])
    rows = [parse.(Float64, split(l)) for l in eachline(joinpath(OUT, "line.txt"))]
    f = joinpath(OUT, "ladder-$k.txt")
    done = Set{Int}(); isfile(f) && for l in eachline(f); push!(done, parse(Int, split(l)[1])); end
    open(f, "a") do io
        for r in rows
            i = Int(r[1]); (i % n == k && !(i in done)) || continue
            t0 = time(); res = one(system, r[5:16], r[17:28])
            print(io, i, " ", repr(r[2]))
            for x in res
                if x isa Vector; for y in x; print(io, " ", repr(y)); end
                else print(io, " ", x isa AbstractFloat ? repr(x) : x); end
            end
            println(io, " ", round(time() - t0, digits = 2)); flush(io)
        end
    end
end
main()
