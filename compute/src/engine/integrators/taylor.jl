# The integrator for double-double: the Taylor method of the package TaylorIntegration, stepped one step at
# a time through the common ODE interface.
#
# Three things here reach into that package, and are the first places to look if it changes:
#   1. The first step of a leg. The package's own `solve` replaces the first step length by one computed
#      from the Taylor coefficients; creating the integrator directly skips that, and a Taylor step is
#      never rejected, so `taylor_integrator` does the same (with the package's rule `stepsize`).
#   2. `_exact_step`, which makes "time + step" exactly representable, fails in double-double; for that type
#      it is replaced by "do not step past the end".
#   3. With derivative-carrying numbers the package computes a step length that carries derivative parts
#      and cannot store it; for such states the step length is taken from the values.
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

TaylorIntegration._exact_step(t0::Double64, δt::Double64, tmax::Double64, s::Int) = s * min(s * δt, s * (tmax - t0))
const TaylorAlg = typeof(TaylorMethod(2))
taylor_step(i) = value(clamp(TaylorIntegration.stepsize(i.cache.uT, i.opts.abstol, i.opts.reltol), abs(i.opts.dtmin), abs(i.opts.dtmax)))
OrdinaryDiffEqCore.stepsize_controller!(i::OrdinaryDiffEqCore.ODEIntegrator{<:TaylorAlg,IIP,<:AbstractVector{<:ForwardDiff.Dual}}, alg::TaylorAlg) where {IIP} = taylor_step(i)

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
function taylor_integrator(m::TaylorSeriesMethod, f!, y0::Vector{NT}, span, tol) where {NT}
    B = basetype(NT)
    rhs, par, parsed = taylor_form(m, f!, NT)
    i = SciMLBase.init(SciMLBase.ODEProblem(rhs, copy(y0), (zero(B), B(span)), par), TaylorMethod(m.order; parse_eqs = parsed); abstol = tol,
                       reltol = zero(tol), dtmin = zero(B), dtmax = B(Inf), save_everystep = false, save_start = false, save_end = false,
                       maxiters = typemax(Int))
    i.dt = abs(TaylorIntegration._exact_step(i.t, taylor_step(i), B(span), 1))
    i
end
open_leg(m::TaylorSeriesMethod, f!, y0, tol) = taylor_integrator(m, f!, y0, 1e12, tol)
reopen!(i::SciMLBase.DEIntegrator, m::TaylorSeriesMethod, f!, y0, tol) = open_leg(m, f!, y0, tol)
function flow(m::TaylorSeriesMethod, f!, y0, Δ, tol)
    i = taylor_integrator(m, f!, y0, Δ, tol)
    SciMLBase.solve!(i)
    i.t == Δ || error("Taylor flow stopped at $(i.t) of $Δ")
    copy(i.u)
end
