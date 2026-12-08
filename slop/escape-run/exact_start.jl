# One start given in the island render's / Agekyan-Anosova coordinates (mass 3 at (-1/2, 0), mass 4 at (1/2, 0), mass 2
# at (x, y)), run exactly as the map runs it (Vern9, Float64, tol 1e-12, derivatives, stretch limit 1e10) to tmax.
# Steve 2026-12-07: does the engine see the Newton brake orbit at (0.0912107151512, 0.0180702150350) as stable?
#   MASSES=2,3,4 julia --project=compute/studies/escape slop/escape-run/exact_start.jl <tmax> x y [x y ...]
using ThreeBody, Escape, Printf
include("frequencies.jl")                                   # friend_to_disc
tmax = parse(Float64, ARGS[1])
for i in 2:2:length(ARGS)
    x, y = parse(Float64, ARGS[i]), parse(Float64, ARGS[i+1]); u, v = friend_to_disc(x, y)
    for der in (true, false)
        t0 = time(); y0 = start_state(ExplicitName(u, v), MASSES, Float64; derivatives = der)
        r = decide(Vern9Method(), y0, MASSES, 1e-12; rule = EscapeRule(tmax = tmax))
        line = Escape.result_line(LatticeName(0, 0, 0), r, time() - t0, false)
        @printf("(%s, %s) -> (u, v) (%.12f, %.12f), derivatives %s: %s\n", ARGS[i], ARGS[i+1], u, v, der, join(split(line)[4:end], " "))
    end
end
