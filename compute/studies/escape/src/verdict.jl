# The per-start program: run one start until its verdict is fixed, and report it.
#
# The run is watched at every step and stops at the first of:
#   :uncertain   the stretch has passed the limit (only when the start carries derivatives): the number type
#                cannot be trusted for this start; it is to be rerun with more digits
#   :escaped     a body satisfies the escape rule: the other two are bound, it is moving outward, the pair's
#                largest separation is at most `ratio` of its distance, and E* ≥ `margin` tidal units
#   :undecided   the end time was reached
#   :failed      the integrator gave up (the status says how)
# If the stretch passes the limit at the same step as a body satisfies the rule, the verdict is :uncertain.
#
# Where the numbers come from (docs/plans/escape-engine-brief.md):
#   ratio 0.1, margin 5     compared on the whole level-6 wedge: escape_rule.txt
#   stretch limit 1e10      compared on the whole level-6 wedge against double-double: stretch_limit-summary.txt
#   end time 1000           compared with 250, 500, 2000, 4000 on the level-6 wedge: settings_compare.txt
#   tolerance (the caller's; 1e-12 in double): compared with 1e-10 … 1e-14 in the same file; 1e-10 gave a wrong body
# KNOWN GAP: the rule trusts the computed E*; the stretch limit is the only guard against its error.

export EscapeRule, decide

Base.@kwdef struct EscapeRule
    ratio::Float64 = 0.1
    margin::Float64 = 5.0
    stretch_limit::Float64 = 1e10
    tmax::Float64 = 1000.0
end

"The body that satisfies the escape rule at the state y (plain numbers), or 0."
function escaping_body(y::AbstractVector, masses, rule::EscapeRule)
    for k in 1:3
        p = escape_quantities(y, masses, k)
        p.bound && p.radial > 0 && p.ε <= rule.ratio && p.Λ >= rule.margin && return k
    end
    0
end

mutable struct Watcher{B,M,I}
    rule::EscapeRule
    masses::M
    values::Vector{B}
    carries::Bool
    body::Int
    largest::Float64
    over::Bool
    itinerary::I                 # nothing, or the syzygies of the run (src/labels.jl)
    closest::Float64             # the smallest distance between two bodies seen at the end of any step
end
function (w::Watcher)(t, y)
    w.closest = min(w.closest, Float64(smallest_side(y)))
    for n in eachindex(w.values)
        w.values[n] = value(y[n])
    end
    w.itinerary === nothing || record!(w.itinerary, w.values)
    if w.carries
        c1, c2 = position_derivatives(y)
        w.largest = max(w.largest, Float64(stretch(c1, c2, largest_side(y))[1]))
        if !(w.largest <= w.rule.stretch_limit)          # also true for a non-finite stretch
            w.over = true
            return true
        end
    end
    w.body = escaping_body(w.values, w.masses, w.rule)
    w.body > 0
end

"""
The verdict for the start state y0 (plain numbers, or carrying two derivative parts, which turns on the
stretch limit), as a named tuple:
(outcome, body, t, status, steps, legs, chart_steps, closest, stretch, stretch_small, sideways,
 largest_stretch, Λ, ε, E_star, dE_star, a_pair, e_pair, syzygies, label).
`body` is 0 unless escaped. The stretches are those of the final state (NaN without derivatives);
`largest_stretch` is the largest seen at any step. Λ, ε, E_star and the derivative of E_star with respect
to the two start coordinates are those of the escaping body at the call (NaN otherwise); `a_pair` and `e_pair`
are the semi-axis and eccentricity of the pair left behind, at the call (NaN otherwise).
With `label = true` the syzygies of the run are watched (src/labels.jl): `syzygies` is their number and `label`
the bound-pair label; otherwise they are -1 and "". Watching them does not change the run.
"""
function decide(method, y0::Vector{NT}, masses::Tuple{Real,Real,Real}, tol::Float64; rule::EscapeRule = EscapeRule(),
                regularization = SwitchingLeviCivita(), maxsteps::Int = 5_000_000, label::Bool = false) where {NT}
    B = basetype(NT); carries = NT !== B && length(derivs(y0[1])) == 2
    itinerary = label ? Itinerary([value(x) for x in y0]) : nothing
    w = Watcher(rule, masses, zeros(B, length(y0)), carries, 0, 0.0, false, itinerary, Inf)
    r = run_to(method, y0, PlainEquations(B.(masses)), rule.tmax, tol; regularization, observe = w, maxsteps)
    outcome = r.status === :stopped ? (w.over ? :uncertain : :escaped) : r.status === :ok ? :undecided : :failed

    σ1 = NaN; σ2 = NaN; σside = NaN
    if carries
        c1, c2 = position_derivatives(r.y); size = largest_side(r.y)
        s = stretch(c1, c2, size); σ1 = Float64(s[1]); σ2 = Float64(s[2])
        v = ntuple(n -> value(r.y[6+n]), 6)
        σside = Float64(stretch(sideways(c1, c2, v)..., size)[1])
    end
    Λ = NaN; ε = NaN; E_star = NaN; dE_star = (NaN, NaN); a_pair = NaN; e_pair = NaN
    if outcome === :escaped
        p = escape_quantities(r.y, masses, w.body)
        a_pair = Float64(value(p.a_p)); e_pair = sqrt(max(0.0, Float64(value(p.e2))))
        Λ = Float64(value(p.Λ)); ε = Float64(value(p.ε)); E_star = Float64(value(p.E_star))
        carries && (dE_star = (Float64(derivs(p.E_star)[1]), Float64(derivs(p.E_star)[2])))
    end
    (; outcome, body = outcome === :escaped ? w.body : 0, t = Float64(r.t), status = r.status, steps = r.steps, legs = r.legs,
     chart_steps = r.chart_steps, closest = w.closest, stretch = σ1, stretch_small = σ2, sideways = σside,
     largest_stretch = carries ? w.largest : NaN, Λ, ε, E_star, dE_star, a_pair, e_pair,
     syzygies = label ? length(itinerary.middles) : -1,
     label = label ? label_text(pair_tokens(itinerary.middles), outcome === :escaped ? w.body : 0) : "")
end
