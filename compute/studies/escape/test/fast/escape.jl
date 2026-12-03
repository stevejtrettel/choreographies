# The escape formulas. Truths: the total energy; pairs built from chosen orbital elements; a direct average
# over the pair's orbit in 256-bit; the exact interaction energy.

using Test, DoubleFloats
using ThreeBody, Escape
import ForwardDiff

others(k) = k == 1 ? (2, 3) : k == 2 ? (1, 3) : (1, 2)

"""
A state in 256-bit, centre of mass at rest: the pair (i, j) on a Kepler orbit (semi-axis a, eccentricity e,
pericentre at angle ω, eccentric anomaly E), body k at R with velocity V relative to the pair's centre.
"""
function build_state(masses, k, a, e, ω, E, R::Complex{BigFloat}, V::Complex{BigFloat})
    i, j = others(k)
    mi, mj, mk = big(masses[i]), big(masses[j]), big(masses[k]); Mp = mi + mj; M = Mp + mk
    a, e, ω, E = big(a), big(e), big(ω), big(E)
    n = sqrt(Mp / a^3); s = sqrt(1 - e^2)
    r = a * complex(cos(E) - e, s * sin(E)) * cis(ω)
    v = (n * a / (1 - e * cos(E))) * complex(-sin(E), s * cos(E)) * cis(ω)
    y = zeros(BigFloat, 12)
    put(b, q, p) = (y[2b-1] = real(q); y[2b] = imag(q); y[6+2b-1] = real(p); y[6+2b] = imag(p))
    cm = -(mk / M) * R; cv = -(mk / M) * V
    put(i, cm - (mj / Mp) * r, cv - (mj / Mp) * v); put(j, cm + (mi / Mp) * r, cv + (mi / Mp) * v); put(k, cm + R, cv + V)
    y
end

"W in 256-bit for a pair vector r and an outer vector R (complex), from its definition."
W_true(r, R, mi, mj, mk) = -mk * (mi * mj / (mi + mj)) * (3 * real(conj(r) * R / abs(R))^2 - abs2(r)) / (2 * abs(R)^3)

@testset "escape" begin
    setprecision(BigFloat, 256)
    MASSES = ((1, 1, 1), (1, 2, 3.5))

    # row 2: the pieces add up to the total energy (centre of mass at rest), 100 random states per mass set
    g = Lcg2(20261124); worst = 0.0
    for masses in MASSES, _ in 1:100, k in 1:3
        y = random_state(g, masses, Float64)
        q = escape_quantities(y, masses, k); i, j = others(k)
        d(a, b) = hypot(y[2b-1] - y[2a-1], y[2b] - y[2a])
        Rk = hypot(y[2k-1] - (masses[i] * y[2i-1] + masses[j] * y[2j-1]) / (masses[i] + masses[j]), y[2k] - (masses[i] * y[2i] + masses[j] * y[2j]) / (masses[i] + masses[j]))
        interaction = -masses[k] * masses[i] / d(k, i) - masses[k] * masses[j] / d(k, j) + masses[k] * (masses[i] + masses[j]) / Rk
        kinetic = sum(masses[b] * (y[6+2b-1]^2 + y[6+2b]^2) / 2 for b in 1:3)
        potential = masses[1] * masses[2] / d(1, 2) + masses[1] * masses[3] / d(1, 3) + masses[2] * masses[3] / d(2, 3)
        worst = max(worst, abs(q.E_out + q.E_pair + interaction - (kinetic - potential)) / (kinetic + potential))
    end
    @test record("escape 2", "E_out + E_pair + interaction against the total energy (relative to K + U), 600 cases", worst, 64 * eps())

    # row 3: a pair built from chosen elements gives them back
    worst = 0.0
    for masses in MASSES, k in 1:3, e in (0.0, 0.3, 0.9), ω in (0.0, 1.1, 2.7), E in (0.4, 2.0, 5.0), φ in (0.3, 1.9)
        a = 1.7; R = 9 * cis(big(φ)); V = complex(big(0.1), big(-0.2))
        q = escape_quantities(Float64.(build_state(masses, k, a, e, ω, E, R, V)), masses, k)
        worst = max(worst, abs(q.a_p - a) / a, abs(q.r_max - 2a) / (2a), abs(q.e2 - e^2), abs(q.eR - e * cos(ω - φ)), q.bound ? 0.0 : Inf)
    end
    @test record("escape 3", "semi-axis, e·e and e·R̂ of a constructed pair, 324 cases", worst, 1e-12)

    # row 4: the averaged correction against a direct average over the pair's orbit (weight 1 − e cos E)
    worst = 0.0
    for masses in MASSES, k in (1, 3), e in (0.0, 0.3, 0.6, 0.9, 0.99), n in 0:15
        i, j = others(k); mi, mj, mk = big(masses[i]), big(masses[j]), big(masses[k])
        a = big(1.3); ω = big(0.6); R = 11 * cis(2 * big(pi) * n / 16 + big(0.05)); N = 64
        mean = sum((1 - big(e) * cos(E)) * W_true(a * complex(cos(E) - big(e), sqrt(1 - big(e)^2) * sin(E)) * cis(ω), R, mi, mj, mk)
                   for E in (2 * big(pi) * m / N for m in 0:N-1)) / N
        q = escape_quantities(Float64.(build_state(masses, k, a, e, ω, 0.7, R, complex(big(0.0)))), masses, k)
        worst = max(worst, Float64(abs(big(q.W_avg) - mean)) / q.U_t)
    end
    @test record("escape 4", "⟨W⟩ against the direct orbit average, in units of U_t, 320 cases", worst, 1e-10)

    # row 5: W against the exact interaction; the remainder falls off as |R|⁻⁵ (equal pair) or |R|⁻⁴ (unequal)
    for (masses, expect) in (((1, 1, 1), -5.0), ((1, 2, 3.5), -4.0)), γ in (0.0, 20.0, 60.0)
        k = 1; i, j = others(k); mi, mj, mk = big(masses[i]), big(masses[j]), big(masses[k]); Mp = mi + mj
        logs = Tuple{Float64,Float64}[]
        for Rmag in (10.0, 20.0, 40.0, 80.0, 160.0)
            y = Double64.(build_state(masses, k, 0.5, 0.0, deg2rad(γ), 0.0, complex(big(Rmag)), complex(big(0.0))))   # |r| = 0.5 at angle γ
            q = escape_quantities(y, masses, k)
            yb = big.(y); pos(b) = complex(yb[2b-1], yb[2b])
            Rv = pos(k) - (mi * pos(i) + mj * pos(j)) / Mp
            exact = -mk * mi / abs(pos(k) - pos(i)) - mk * mj / abs(pos(k) - pos(j)) + mk * Mp / abs(Rv)
            push!(logs, (log(Rmag), Float64(log(abs(exact - big(q.W))))))
        end
        xs = first.(logs); ys = last.(logs); xm = sum(xs) / 5; ym = sum(ys) / 5
        slope = sum((xs .- xm) .* (ys .- ym)) / sum((xs .- xm) .^ 2)
        @test record("escape 5", "masses $masses, angle $(γ)°: exponent of the remainder after W against $expect", abs(slope - expect), 0.2)
    end

    # row 6: the averaged correction stays within its derived range
    g = Lcg2(7); lo = Inf; hi = -Inf; bound = 0
    for masses in MASSES, _ in 1:5000
        y = random_state(g, masses, Float64); k = 1 + Int(floor(3 * next_unit!(g))) % 3
        q = escape_quantities(y, masses, k)
        q.bound || continue
        bound += 1; lo = min(lo, q.W_avg / q.U_t); hi = max(hi, q.W_avg / q.U_t)
    end
    @test record("escape 6", "at least 1,000 of 10,000 random states have a bound pair", bound >= 1000)
    @test record("escape 6", "⟨W⟩/U_t never below −0.625 (amount below)", max(0.0, -0.625 - lo), 1e-12)
    @test record("escape 6", "⟨W⟩/U_t never above 0.3125 (amount above)", max(0.0, hi - 0.3125), 1e-12)
    println(RESULTS[], "escape 6\trange reached\t", lo, "\t", hi, "\tbound pairs\t", bound)

    # row 7: a known body leaving a circular pair
    for masses in MASSES, k in 1:3
        y = Float64.(build_state(masses, k, 0.5, 0.0, 0.3, 1.0, complex(big(50.0)), complex(big(2.0))))
        q = escape_quantities(y, masses, k)
        @test record("escape 7", "masses $masses, body $k leaving: E_out > 0, moving outward, pair bound, ε = 1/50",
                     q.bound && q.E_out > 0 && q.radial > 0 && q.E_pair < 0 && abs(q.ε - 1 / 50) < 1e-12 && q.Λ > 1)
        for other in others(k)
            o = escape_quantities(y, masses, other)
            @test record("escape 7", "masses $masses, body $k leaving, asked about body $other: pair not bound, the rest none",
                         !o.bound && o.E_pair > 0 && isnan(o.Λ) && isnan(o.ε) && isnan(o.W_avg) && isfinite(o.E_out) && isfinite(o.W))
        end
    end

    # the outward speed carries its sign: body k moving inward, sideways and obliquely, at speed 2
    worst = 0.0
    for masses in MASSES, k in 1:3, (φ, expect) in ((pi, -2.0), (pi / 2, 0.0), (-pi / 2, 0.0), (2.0, 2 * cos(2.0)), (0.0, 2.0))
        R = 50 * cis(big(0.4)); V = 2 * cis(big(0.4) + big(φ))                 # V at angle φ from the outward direction
        q = escape_quantities(Float64.(build_state(masses, k, 0.5, 0.2, 0.3, 1.0, R, V)), masses, k)
        worst = max(worst, abs(q.radial - expect))
    end
    @test record("escape 7", "outward speed with its sign: inward, sideways, oblique, outward", worst, 1e-12)

    # row 8: the scaling symmetry (lengths × s, speeds × s^(−1/2)) leaves Λ and ε unchanged
    worst = 0.0; s = 7.3
    for masses in MASSES, k in 1:3
        y = Float64.(build_state(masses, k, 1.2, 0.4, 0.9, 2.2, 14 * cis(big(0.8)), complex(big(0.3), big(0.4))))
        z = vcat(y[1:6] .* s, y[7:12] ./ sqrt(s))
        p = escape_quantities(y, masses, k); q = escape_quantities(z, masses, k)
        worst = max(worst, abs(q.Λ - p.Λ) / abs(p.Λ), abs(q.ε - p.ε) / p.ε)
    end
    @test record("escape 8", "Λ and ε under scaling by 7.3 (relative)", worst, 1e-12)

    # the same numbers in double-double, and with derivative parts carried
    y = build_state((1, 2, 3.5), 2, 1.2, 0.4, 0.9, 2.2, 14 * cis(big(0.8)), complex(big(0.3), big(0.4)))
    p = escape_quantities(Float64.(y), (1, 2, 3.5), 2); q = escape_quantities(Double64.(y), (1, 2, 3.5), 2)
    @test record("escape", "double against double-double: Λ (relative)", abs(p.Λ - Float64(q.Λ)) / abs(p.Λ), 1e-12)
    d = escape_quantities([ForwardDiff.Dual{Nothing}(Float64(y[n]), n == 1 ? 1.0 : 0.0) for n in 1:12], (1, 2, 3.5), 2)
    h = 1e-6; yp = Float64.(y); ym = Float64.(y); yp[1] += h; ym[1] -= h
    fd = (escape_quantities(yp, (1, 2, 3.5), 2).E_star - escape_quantities(ym, (1, 2, 3.5), 2).E_star) / 2h
    @test record("escape", "values with derivative parts equal the plain values", value(d.E_star) == p.E_star && value(d.Λ) == p.Λ)
    @test record("escape", "derivative of E* against a difference quotient (relative)", abs(derivs(d.E_star)[1] - fd) / abs(fd), 1e-7)
end
