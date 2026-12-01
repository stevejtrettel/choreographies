# Diagnostic for one start: true errors (against the Double64 Taylor-sides reference B, tol 1e-28) of several
# double runs, at every check in a window, with the chart each run is in and the pair distances.
#   julia slop/trust/diag.jl <id> <t0> <t1> [every]
# Runs: P 1e-13, Q 1e-14, R 1e-12, S 1e-15 (all switching LC); K = Cartesian only at 1e-13 (never enters LC);
# and the reference in Cartesian form (Taylor, Double64, 1e-28): eCart = |B − Bcart|.
include("exp1_lib.jl")
function diag()
    id = parse(Int, ARGS[1]); t0 = parse(Float64, ARGS[2]); t1 = parse(Float64, ARGS[3]); every = length(ARGS) >= 4 ? parse(Int, ARGS[4]) : 1
    system = NBody([1.0, 1.0, 1.0]); m = system.m
    y0 = [parse.(Float64, split(l)) for l in eachline(joinpath(LB_ROOT, "starts.txt"))][id+1][4:15]
    names = ["P13", "Q14", "R12", "S15", "K13"]; tols = [1e-13, 1e-14, 1e-12, 1e-15, 1e-13]
    runs = Switcher{Float64}[]
    for (nm, tol) in zip(names, tols)
        ENTER[] = nm == "K13" ? 0.0 : 0.1
        st = Switcher(system, Float64, tol); reset!(st, 0.0, y0); push!(runs, st)
    end
    B = Dense(Ref.Double64, y0, m, 1e-28)
    Bc = Ref.TaylorStepper(Ref.Double64, y0, m, 1e-28; sides = false)
    out = zeros(12); alive = trues(5); t = CHECK_DT; n = 0
    E0 = energy(system, copy(y0))
    @printf("%8s %7s %7s %7s %7s %7s %8s  %s  %9s %9s %9s  %8s %8s\n", "t", "eP13", "eQ14", "eR12", "eS15", "eK13", "eRefCart", "chartP chartQ", "r12", "r13", "r23", "dE_P", "dE_Q")
    while t <= t1 + 1e-9
        n += 1
        at!(B, t) || break
        sB = Float64(max(Ref.dist(B.u, 1, 2), Ref.dist(B.u, 1, 3), Ref.dist(B.u, 2, 3)))
        errs = fill(NaN, 5); dE = fill(NaN, 5); charts = ["--", "--", "--", "--", "--"]
        for (i, st) in enumerate(runs)
            alive[i] || continue
            ENTER[] = names[i] == "K13" ? 0.0 : 0.1
            ok = true
            while st.tCur < t; step!(st) == OK || (ok = false; break); end
            ok || (alive[i] = false; continue)
            interpolate!(st, t, out)
            e = 0.0; for k in 1:6; e = max(e, Float64(abs(Ref.Double64(out[k]) - B.u[k]))); end
            errs[i] = e / sB; dE[i] = energy(system, out) - E0
            lc = st.lastLC; charts[i] = lc === nothing ? "ca" : "$(lc.system.i+1)$(lc.system.j+1)"
        end
        show = t >= t0 - 1e-9 && n % every == 0
        if show
            Ref.advance!(Bc, t)
            ec = 0.0; uc = Ref.cart(Bc); for k in 1:6; ec = max(ec, Float64(abs(uc[k] - B.u[k]))); end
            l(x) = isnan(x) ? "    --" : @sprintf("%7.2f", log10(max(x, 1e-99)))
            @printf("%8.2f %s %s %s %s %s %s      %s    %s   %9.2e %9.2e %9.2e  %8.1e %8.1e\n", t, l(errs[1]), l(errs[2]), l(errs[3]), l(errs[4]), l(errs[5]), l(ec / sB),
                charts[1], charts[2], Float64(Ref.dist(B.u, 1, 2)), Float64(Ref.dist(B.u, 1, 3)), Float64(Ref.dist(B.u, 2, 3)), dE[1], dE[2])
        end
        t += CHECK_DT
    end
end
diag()
