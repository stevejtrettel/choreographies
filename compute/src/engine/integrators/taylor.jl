# The integrator for double-double and above: the Taylor method of the package TaylorIntegration, stepped
# one step at a time through the common ODE interface.
#
# Taylor decides each step before taking it, from the series of the solution at the current point, and
# never checks afterwards (compute/README.md §4). Three changes to the package make that decision right,
# or make the landing on the end time work. Each is one marked place below, has a test that fails
# without it (test/fast/taylorchanges.jl), and goes when the package fixes it:
#   T1. the first step of a leg is chosen from the series;
#   T2. landing on the end time in double-double;
#   T3. with derivatives, the step rule sees the derivative parts.
# Measured with TaylorIntegration 0.18.20 and OrdinaryDiffEqCore 4.19.1 (README §4).
#
# The package's fast path needs the equations in a restricted form its parser accepts. A model provides
# them through `restricted_form` (engine/equations.jl); equations without one use the general path.

using TaylorIntegration
using DoubleFloats: Double64
export TaylorSeriesMethod

"The Taylor method of the given order; `parsed = false` uses the package's general (slow) path."
struct TaylorSeriesMethod
    order::Int
    parsed::Bool
end
TaylorSeriesMethod(order::Int) = TaylorSeriesMethod(order, true)

# T2. The package makes "time + step" exactly representable, checking each candidate with TwoSum, which
# assumes correctly rounded addition. Double-double addition is not correctly rounded, so the check can
# fail every time and the package stops with an error (5.5% of 10⁶ random inputs; a real run landing at
# 2π). For Double64 the step is only cut so as not to pass the end time, as the package's own fallback
# for other number types does. (With T3 this also applies with derivatives: the step is then a Double64.)
TaylorIntegration._exact_step(t0::Double64, δt::Double64, tmax::Double64, s::Int) = s * min(s * δt, s * (tmax - t0))

# T3. The step rule measures each Taylor coefficient by `_norminf`; for a ForwardDiff number the package
# measures its value only, so a derivative whose series converges more slowly goes unnoticed (circular
# Kepler orbit, one period: derivative error 2.6e-5 at tolerance 1e-12). Here a dual's size counts its
# derivative parts, as DiffEq's error measure does for Vern9. The size, and so the step, is then a plain
# number of the base type.
TaylorIntegration._norminf(x::ForwardDiff.Dual) = mapreduce(abs, max, ForwardDiff.partials(x); init = abs(ForwardDiff.value(x)))

"""
The right-hand side, parameters and choice of path the Taylor package is given for a set of equations:
the restricted form when there is one (fast path, or the general path on the same function when
`parsed = false`), otherwise `eq(dy, y)` on the general path. The constants are given in the number type
of the state, as before the equations were written once (2026-12-02).
"""
function taylor_form(m::TaylorSeriesMethod, eq, ::Type{NT}) where {NT}
    form = restricted_form(eq)
    form === nothing && return (wrap(eq), nothing, false)
    f!, p = form
    (f!, NT[p...], m.parsed)
end

"A Taylor integrator from y0 over [0, span], ready for its first step."
function taylor_integrator(m::TaylorSeriesMethod, f!, y0::Vector{NT}, span, tol) where {NT}
    B = basetype(NT)
    rhs, par, parsed = taylor_form(m, f!, NT)
    i = SciMLBase.init(SciMLBase.ODEProblem(rhs, copy(y0), (zero(B), B(span)), par), TaylorMethod(m.order; parse_eqs = parsed); abstol = tol,
                       reltol = zero(tol), dtmin = zero(B), dtmax = B(Inf), save_everystep = false, save_start = false, save_end = false,
                       maxiters = typemax(Int))
    # T1. Creating the integrator takes the first step length from the interface's generic guess, not from
    # the series, and a Taylor step is never rejected: at the pericentre of an orbit of eccentricity 0.999
    # the guess was 7.5× too long and the state after it wrong by 5000 times its size, silently. The
    # package's own `solve` replaces the guess by the series' step; so does this, with the same rule.
    # (`value`: a plain number, whether or not T3 has made the step rule's size one.)
    h = value(clamp(TaylorIntegration.stepsize(i.cache.uT, i.opts.abstol, i.opts.reltol), abs(i.opts.dtmin), abs(i.opts.dtmax)))
    i.dt = abs(TaylorIntegration._exact_step(i.t, h, B(span), 1))
    i
end
open_leg(m::TaylorSeriesMethod, f!, y0, tol) = taylor_integrator(m, f!, y0, 1e12, tol)
reopen!(i::SciMLBase.DEIntegrator, m::TaylorSeriesMethod, f!, y0, tol) = open_leg(m, f!, y0, tol)
function flow(m::TaylorSeriesMethod, f!, y0, Δ, tol)
    # (choosing the first step can fail too: from a start at a collision, 2026-12-03)
    i = try
        integrator = taylor_integrator(m, f!, y0, Δ, tol)
        SciMLBase.solve!(integrator)
        integrator
    catch ex
        ex isa ErrorException || rethrow()
        return nothing                                  # as in advance! (common.jl)
    end
    i.t == Δ || return nothing
    copy(i.u)
end
