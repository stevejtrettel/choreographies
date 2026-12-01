# Does "one start is just slightly ahead of its neighbour along the same orbit" inflate the stretch?
# Each start of the segment, double with ∂/∂u, ∂/∂v, to its first escape detection. There, the stretch as defined
# (largest singular value of J / size, J = ∂positions/∂(u, v)) and the same after removing from each column of J
# its component along the velocity (the position change a pure time shift would give).
#   julia slop/stretch/sideways.jl   → output/stretch/sideways.txt   (i body tDet smax smaxSideways)
include(joinpath(@__DIR__, "..", "trust", "core.jl"))
include(joinpath(@__DIR__, "startmap.jl"))
const OUT = joinpath(@__DIR__, "..", "..", "output", "stretch")
const D2 = Dual{2}
function smax(cu, cv, sz)
    a = sum(abs2, cu); b = sum(cu .* cv); c = sum(abs2, cv)
    sqrt(0.5 * (a + c) + sqrt((0.5 * (a - c))^2 + b^2)) / sz
end
function main()
    system = NBody([1.0, 1.0, 1.0]); m = system.m
    rows = [parse.(Float64, split(l)) for l in eachline(joinpath(OUT, "line.txt"))]
    open(joinpath(OUT, "sideways.txt"), "w") do io
        for r in rows
            y0 = start_state(D2(r[3], (1.0, 0.0)), D2(r[4], (0.0, 1.0))); L0 = size3([y0[k].v for k in 1:12])
            P = Switcher(system, D2, 1e-13); reset!(P, zero(D2), y0); o = zeros(D2, 12); yv = zeros(12); t = 0.05; res = (-1, -1.0, -1.0, -1.0)
            while t <= 1000 + 1e-9
                ok = true
                while val(P.tCur) < t; step!(P) == OK || (ok = false; break); end
                ok || break
                interpolate!(P, t, o); for k in 1:12; yv[k] = o[k].v; end
                b = escapedBody(yv, m, L0)
                if b >= 0
                    cu = [o[k].d[1] for k in 1:6]; cv = [o[k].d[2] for k in 1:6]; vel = yv[7:12]; sz = size3(yv); vv = sum(abs2, vel)
                    pu = cu .- (sum(cu .* vel) / vv) .* vel; pv = cv .- (sum(cv .* vel) / vv) .* vel
                    res = (b, t, smax(cu, cv, sz), smax(pu, pv, sz)); break
                end
                t += 0.05
            end
            println(io, Int(r[1]), " ", res[1], " ", repr(res[2]), " ", repr(res[3]), " ", repr(res[4]))
        end
    end
end
main()
