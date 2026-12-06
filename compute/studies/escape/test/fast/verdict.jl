# The per-start program, on three starts whose behaviour was recorded in the whole-wedge run of 2026-11-24
# (output/escape-engine/experiments/stretch_limit.txt): calm (6, 2, −3), strongly stretching (6, 8, −5),
# and one that never escapes by t = 1000 with little stretch (6, 4, −5).
#
# Only what is reproducible is tested against the record. These runs pass close encounters, so a change of
# one unit in the last place of the start (value or derivative seed) moves the time of the call by up to a
# step and the stretch by tens of percent; outcome and body do not change (measured 2026-12-02 on 1-ulp
# nudges: calm start t 6.173–6.188, largest stretch 226–340; wild start t 185.4–186.9). So: outcome and
# body exactly, times within 1% (2% for the long wild run, whose nudges reached 0.8%), and the stretch
# through its own consistency rows.

using Test
using ThreeBody, Escape

@testset "verdict" begin
    M = (1, 1, 1); method = Vern9Method(); tol = 1e-12
    with(name) = start_state(name, M, Float64; derivatives = true)
    calm = reduce_name(6, 2, -3); wild = reduce_name(6, 8, -5); bounded = reduce_name(6, 4, -5)

    # a calm start: escaped, with the body and time of the recorded run
    r = decide(method, with(calm), M, tol)
    @test record("verdict 1", "calm start: escaped, body 1", r.outcome === :escaped && r.body == 1 && r.status === :stopped)
    @test record("verdict 1", "calm start: time of the call against the recorded 6.186 (relative)", abs(r.t - 6.18602367037402) / 6.186, 0.01)
    # the record is consistent with the rule and with the formulas
    y = run_to(method, with(calm), PlainEquations(Float64.(M)), r.t, tol; regularization = SwitchingLeviCivita()).y
    p = escape_quantities(ThreeBody.value.(y), M, r.body)
    @test record("verdict 1", "the recorded Λ, ε, E* are those of the state at the call (relative)",
                 max(abs(p.Λ - r.Λ) / r.Λ, abs(p.ε - r.ε) / r.ε, abs(p.E_star - r.E_star) / abs(r.E_star)), 1e-6)
    @test record("verdict 1", "at the call the rule holds: bound, outward, ε ≤ 0.1, Λ ≥ 5", p.bound && p.radial > 0 && r.ε <= 0.1 && r.Λ >= 5)
    @test record("verdict 1", "stretches are finite, ordered, and sideways is not larger",
                 isfinite(r.stretch) && r.stretch >= r.stretch_small >= 0 && r.sideways <= r.stretch * (1 + 1e-12) && r.stretch <= r.largest_stretch * (1 + 1e-12))
    @test record("verdict 1", "the derivative of E* is finite", all(isfinite, r.dE_star))

    # without derivatives: the same body at nearly the same time, and no stretch reported
    q = decide(method, start_state(calm, M, Float64), M, tol)
    @test record("verdict 2", "no derivatives: same verdict and body", q.outcome === :escaped && q.body == 1)
    @test record("verdict 2", "no derivatives: time of the call within 0.5 (the steps differ)", abs(q.t - r.t), 0.5)
    @test record("verdict 2", "no derivatives: stretches are NaN", isnan(q.stretch) && isnan(q.largest_stretch) && isnan(q.sideways) && all(isnan, q.dE_star))

    # a strongly stretching start: uncertain, stopped when the limit is passed, well before its recorded call at 186.9
    r = decide(method, with(wild), M, tol)
    @test record("verdict 3", "stretching start: uncertain, no body", r.outcome === :uncertain && r.body == 0 && isnan(r.Λ))
    @test record("verdict 3", "it stopped when the stretch passed 1e10, before the recorded call", r.largest_stretch > 1e10 && r.t < 186.9)
    # the limit is a setting: with it removed the same start is called as recorded, body 2
    r = decide(method, with(wild), M, tol; rule = EscapeRule(stretch_limit = Inf))
    @test record("verdict 3", "with no stretch limit: escaped, body 2", r.outcome === :escaped && r.body == 2)
    @test record("verdict 3", "with no stretch limit: time of the call against the recorded 186.93 (relative)", abs(r.t - 186.93275839370298) / 186.93, 0.02)
    # and a tiny limit makes even the calm start uncertain
    r = decide(method, with(calm), M, tol; rule = EscapeRule(stretch_limit = 2.0))
    @test record("verdict 3", "stretch limit 2 on the calm start: uncertain", r.outcome === :uncertain && r.largest_stretch > 2.0)

    # the end time
    r = decide(method, with(bounded), M, tol; rule = EscapeRule(tmax = 50.0))
    @test record("verdict 4", "a start with no escape by the end time: undecided, at exactly that time", r.outcome === :undecided && r.t == 50.0 && r.body == 0 && r.status === :ok)
    r = decide(method, with(calm), M, tol; rule = EscapeRule(tmax = 2.0))
    @test record("verdict 4", "the calm start with end time 2: undecided", r.outcome === :undecided && r.t == 2.0)

    # the rule on constructed states: a body far out with positive energy is called only if it is moving outward
    for masses in ((1, 1, 1), (1, 2, 3.5)), k in 1:3
        out = Float64.(build_state(masses, k, 0.5, 0.2, 0.3, 1.0, complex(big(50.0)), complex(big(2.0))))
        back = Float64.(build_state(masses, k, 0.5, 0.2, 0.3, 1.0, complex(big(50.0)), complex(big(-2.0))))
        @test record("verdict 6", "masses $masses, body $k far out with positive energy: called when leaving, not when arriving",
                     Escape.escaping_body(out, masses, EscapeRule()) == k && Escape.escaping_body(back, masses, EscapeRule()) == 0)
    end

    # the rule's numbers are settings: a stricter ratio calls the same body later
    a = decide(method, with(calm), M, tol); b = decide(method, with(calm), M, tol; rule = EscapeRule(ratio = 0.05))
    @test record("verdict 5", "ratio 0.05 instead of 0.1: same body, later, with ε ≤ 0.05", b.body == a.body && b.t > a.t && b.ε <= 0.05)
end
