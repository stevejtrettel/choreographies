# Conservation and invariances of three-body runs through charts (SwitchingLeviCivita), in both
# integrators and number types. The start: the triangle of THREE_BODY_START (reference.jl) with masses
# (1, 1.5, 0.7), centred, spun and pushed, so that it has angular momentum J = 1.76 and energy −0.92;
# to t = 8 it takes 5 legs, through charts. Each transformed start is made in 256 bits from the exact
# start, then rounded; each result is compared with the transformed result of the untransformed run.
#
# Truths: the symmetries themselves. Momentum and the centre of mass stay at 0, J and H stay constant;
# rotating, reflecting, relabelling the bodies, scaling (q → λq, v → v/√λ, t → λ^(3/2) t), and reversing
# time (run, reverse the velocities, run again) commute with the run. Translation and a uniform boost
# commute with the plain equations (NoRegularization); the charts require the centre of mass at rest at
# the origin, so only the plain run is tested for them.
#
# Bounds (measured 2026-12-03): about 10× the measured value, beside it in BOUNDS, with a floor of 100 ε
# of the number type (reflection and some relabellings measure exactly 0). Momentum and centre of mass are
# rounding, so they are relative, |Σ m v| / Σ m|v| and |Σ m q| / Σ m|q|, worst over the steps: they
# measure at most 7.2 ε and take the floor, 100 ε.

using Test, DoubleFloats
using ThreeBody
import ForwardDiff

@testset "invariance" begin
    setprecision(BigFloat, 256)
    masses = (1.0, 1.5, 0.7); tend = 8.0
    CASES = (("Vern9", Vern9Method(), Float64, 1e-12), ("Vern9", Vern9Method(), Double64, 1e-22),
             ("Taylor", TaylorSeriesMethod(28), Float64, 1e-12), ("Taylor", TaylorSeriesMethod(28), Double64, 1e-24))
    BOUNDS = Dict(                  # measured 2026-12-03, in the order of the fields
        "Vern9 Float64"   => (P = 0.0, C = 0.0, J = 1e-12, H = 2e-11,                     # 3.0ε, 2.8ε, 1.0e-13, 2.0e-12
                              rotation = 4e-10, reflection = 0.0, relabel = 1.5e-12,       # 4.0e-11, 0, 1.5e-13
                              scale = 4e-10, reversal = 3e-10, galilean = 8e-11),          # 4.1e-11, 2.7e-11, 7.6e-12
        "Vern9 Double64"  => (P = 0.0, C = 0.0, J = 3e-23, H = 6e-22,                     # 2.4ε, 7.2ε, 3.3e-24, 5.7e-23
                              rotation = 3e-22, reflection = 0.0, relabel = 2.5e-28,       # 2.7e-23, 0, 2.4e-29
                              scale = 5e-21, reversal = 6e-21, galilean = 8e-22),          # 5.0e-22, 6.2e-22, 7.8e-23
        "Taylor Float64"  => (P = 0.0, C = 0.0, J = 1.3e-11, H = 1.4e-11,                 # 2.0ε, 1.7ε, 1.3e-12, 1.4e-12
                              rotation = 7e-11, reflection = 0.0, relabel = 0.0,           # 6.7e-12, 0, 8.9e-16
                              scale = 2.6e-9, reversal = 6e-11, galilean = 2.2e-12),       # 2.6e-10, 5.6e-12, 2.2e-13
        "Taylor Double64" => (P = 0.0, C = 0.0, J = 4e-24, H = 2e-24,                     # 1.1ε, 2.5ε, 3.8e-25, 2.0e-25
                              rotation = 4e-23, reflection = 0.0, relabel = 0.0,           # 3.5e-24, 0, 2.2e-31
                              scale = 1e-22, reversal = 6e-24, galilean = 2e-28))          # 1.0e-23, 6.0e-25, 1.9e-29

    # the start, exact in 256 bits
    M = sum(big.(masses))
    q = big.(THREE_BODY_START)
    for d in 1:2
        c = sum(masses[b] * q[2b-2+d] for b in 1:3) / M
        for b in 1:3; q[2b-2+d] -= c; end
    end
    ω = big(0.15); v = [isodd(k) ? -ω * q[k+1] : ω * q[k-1] for k in 1:6]
    v[1] += big(0.1); v[4] -= big(0.05)
    for d in 1:2
        c = sum(masses[b] * v[2b-2+d] for b in 1:3) / M
        for b in 1:3; v[2b-2+d] -= c; end
    end
    y00 = vcat(q, v)

    # the transformations, on 256-bit states
    rotate(y, θ) = (c = cos(big(θ)); s = sin(big(θ)); out = copy(y);
                    for k in (1, 3, 5, 7, 9, 11); out[k] = c * y[k] - s * y[k+1]; out[k+1] = s * y[k] + c * y[k+1]; end; out)
    reflect(y) = [isodd(k) ? -y[k] : y[k] for k in 1:12]
    relabel(y, p) = vcat(reduce(vcat, [y[2p[b]-1:2p[b]] for b in 1:3]), reduce(vcat, [y[6+2p[b]-1:6+2p[b]] for b in 1:3]))
    scale(y, λ) = vcat(y[1:6] .* λ, y[7:12] ./ sqrt(big(λ)))
    reverse_v(y) = vcat(y[1:6], -y[7:12])
    boost(y, D, V, t) = vcat([y[k] + D[2 - k % 2] + V[2 - k % 2] * t for k in 1:6], [y[6+k] + V[2 - k % 2] for k in 1:6])
    gap(a, b) = Float64(maximum(abs.(big.(a) .- big.(b))))
    J(y) = sum(big(masses[b]) * (big(y[2b-1]) * big(y[6+2b]) - big(y[2b]) * big(y[6+2b-1])) for b in 1:3)
    relative_sum(y, off) = maximum(abs(sum(big(masses[b]) * big(y[off+2b-2+d]) for b in 1:3)) /
                                   sum(big(masses[b]) * abs(big(y[off+2b-2+d])) for b in 1:3) for d in 1:2)

    for (name, method, T, tol) in CASES
        tag = "$name $T"
        bound(field) = max(getfield(BOUNDS[tag], field), 100 * Float64(eps(T)))
        run(y; m = masses, t = tend, reg = SwitchingLeviCivita(), observe = nothing) =
            run_to(method, T.(y), PlainEquations(T.(m)), t, tol; regularization = reg, observe)

        # rows 1, 2: along the run
        y0 = T.(y00); J0 = J(y0); H0 = big(energy(y0, masses))
        wP = 0.0; wC = 0.0; wJ = 0.0; wH = 0.0
        r = run(y00; observe = (t, y) -> (wP = max(wP, Float64(relative_sum(y, 6))); wC = max(wC, Float64(relative_sum(y, 0)));
                                          wJ = max(wJ, Float64(abs(J(y) - J0))); wH = max(wH, Float64(abs(big(energy(y, masses)) - H0))); false))
        @test record("invariance 1", "$tag: the run ends ok after at least 5 legs", r.status === :ok && r.legs >= 5)
        @test record("invariance 1", "$tag: momentum along the run, |Σ m v| / Σ m|v|", wP, bound(:P))
        @test record("invariance 1", "$tag: centre of mass along the run, |Σ m q| / Σ m|q|", wC, bound(:C))
        @test record("invariance 2", "$tag: angular momentum along the run, |J − J₀|", wJ, bound(:J))
        @test record("invariance 2", "$tag: energy along the run, |H − H₀|", wH, bound(:H))

        # row 3: the symmetries commute with the run
        @test record("invariance 3", "$tag: rotation by 1 rad", gap(run(rotate(y00, 1)).y, rotate(big.(r.y), 1)), bound(:rotation))
        @test record("invariance 3", "$tag: reflection x → −x", gap(run(reflect(y00)).y, reflect(big.(r.y))), bound(:reflection))
        p = (2, 3, 1)
        @test record("invariance 3", "$tag: bodies relabelled (2, 3, 1)", gap(run(relabel(y00, p); m = masses[collect(p)]).y, relabel(r.y, p)), bound(:relabel))
        @test record("invariance 3", "$tag: scaled by 4 (time by 8)", gap(run(scale(y00, 4); t = 8 * tend).y, scale(big.(r.y), 4)), bound(:scale))
        @test record("invariance 3", "$tag: time reversal, back to the start", gap(run(reverse_v(big.(r.y))).y, reverse_v(y0)), bound(:reversal))

        # row 4: translation and boost, plain equations only
        D = (big(2.0), big(1.0)); V = (big(0.3), big(-0.1))
        a = run(y00; reg = NoRegularization()); b = run(boost(y00, D, V, 0); reg = NoRegularization())
        @test record("invariance 4", "$tag: plain equations, shifted by (2, 1) and moving at (0.3, −0.1)",
                     a.status === :ok && b.status === :ok ? gap(b.y, boost(big.(a.y), D, V, big(tend))) : Inf, bound(:galilean))

        # row 5: the charts refuse a start whose centre of mass is not at rest at the origin (before
        # 2026-12-03 they ran it, ok, and were off by 4.5); shifted only, moving only, and by 1e-12 only
        refused(y) = try run(y); false catch ex; ex isa ArgumentError end
        @test record("invariance 5", "$tag: switching refuses the start shifted by (2, 1), the start moving at (0.3, −0.1), and the start shifted by 1e-12",
                     refused(boost(y00, D, (big(0.0), big(0.0)), 0)) && refused(boost(y00, (big(0.0), big(0.0)), V, 0)) &&
                     refused(boost(y00, (big(1e-12), big(0.0)), (big(0.0), big(0.0)), 0)))

        # row 6: the same for the derivative parts: a derivative that moves the centre of mass (along q1x,
        # along v1x) is refused, one that keeps it (q1x by m2, q2x by −m1) is not. Before 2026-12-03 only the
        # values were checked, and the charts returned such derivatives ok, off by m1/M.
        seeded(k, d) = [ForwardDiff.Dual{Nothing}(T(y00[n]), T(get(Dict(zip(k, d)), n, 0))) for n in 1:12]
        check(y) = try check_start(SwitchingLeviCivita(), y, PlainEquations(T.(masses))); true catch ex; ex isa ArgumentError ? false : rethrow() end
        @test record("invariance 6", "$tag: switching refuses derivatives moving the centre of mass (∂/∂q1x, ∂/∂v1x), and accepts one keeping it",
                     !check(seeded((1,), (1,))) && !check(seeded((7,), (1,))) && check(seeded((1, 3), (masses[2], -masses[1]))))
    end
end
