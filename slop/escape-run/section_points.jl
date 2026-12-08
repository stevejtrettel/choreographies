# The section points themselves for a few starts (Steve 2026-12-07: draw a quasi-periodic orbit on a torus and one
# that is not). Same section and run as frequencies.jl (maxima of I; point (x', y', x'', y'')), which stores only the
# analysis; here every point is written, one start per file, and the analysis is printed to check against the
# sweep's freq files.
#   MASSES=2,3,4 julia --project=compute/studies/escape slop/escape-run/section_points.jl <crossings> <out dir under runs/> L a b [L a b ...]
#   ... section_points.jl <crossings> <out dir> friend x y [x y ...]   (starts in the island render's brake coordinates,
#       = the Agekyan-Anosova D of picture_sweep_anosova.py: mass 3 at -1/2, mass 4 at +1/2, mass 2 at (x, y))
# -> <out dir>/section-L-a-b.txt (or section-x-y.txt): lines x' y' x'' y'' (the first is the start)
include("frequencies.jl")
count = parse(Int, ARGS[1]); runs = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
out = joinpath(runs, ARGS[2]); mkpath(out)
friend = ARGS[3] == "friend"
starts = friend ? [(ARGS[i], ARGS[i+1]) for i in 4:2:length(ARGS)] : [Tuple(ARGS[i:i+2]) for i in 3:3:length(ARGS)]
for st in starts
    if friend
        u, v = friend_to_disc(parse(Float64, st[1]), parse(Float64, st[2])); name = ExplicitName(u, v); tag = "$(st[1])-$(st[2])"
    else
        L, a, b = parse.(Int, st); name = reduce_name(L, a, b); tag = "$L-$a-$b"
    end
    m = Float64.(MASSES); eq = PlainEquations(m)
    y0 = start_state(name, MASSES, Float64); q0 = y0[1:6]; v0 = y0[7:12]; dy = zeros(12); eq(dy, y0)
    size0 = max(hypot(q0[3] - q0[1], q0[4] - q0[2]), hypot(q0[5] - q0[1], q0[6] - q0[2]), hypot(q0[5] - q0[3], q0[6] - q0[4]))
    S = Section(m, eq, count, size0, 0.0, q0, v0, dy[7:12], idot(q0, v0, m), 0.0, false,
                [shape_point(q0, v0)], Tuple{Float64,Float64}[], false, zeros(12), zeros(12))
    r = run_to(Vern9Method(), y0, eq, 12.0 * count, TOL; regularization = SwitchingLeviCivita(), observe = S)
    A = analyze(S.points)
    @printf("%s: %d points, t %.1f, escaped %s; nuIn %.12g nuTr %.12g ampIn %.6g ampTr %.6g diffusion %.4f\n",
            tag, length(S.points), r.t, S.escaped, A[1], A[2], A[3], A[4], A[5])
    open(joinpath(out, "section-$tag.txt"), "w") do io
        println(io, "# section points (x', y', x'', y''), frequencies.jl section, masses $MASSES, start $tag")
        for p in S.points; @printf(io, "%.15g %.15g %.15g %.15g\n", p...); end
    end
end
