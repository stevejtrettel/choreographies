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
# The package's fast path needs the equations in a restricted form its parser accepts; they are below, and
# are the same equations as cartesian.jl and levicivita.jl.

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

@taylorize function plain_parsed!(dy, y, m, t)
    dx12 = y[3] - y[1]; dy12 = y[4] - y[2]
    dx13 = y[5] - y[1]; dy13 = y[6] - y[2]
    dx23 = y[5] - y[3]; dy23 = y[6] - y[4]
    i12 = (dx12^2 + dy12^2)^(-1.5)
    i13 = (dx13^2 + dy13^2)^(-1.5)
    i23 = (dx23^2 + dy23^2)^(-1.5)
    dy[1] = y[7]; dy[2] = y[8]; dy[3] = y[9]; dy[4] = y[10]; dy[5] = y[11]; dy[6] = y[12]
    dy[7] = m[2] * (dx12 * i12) + m[3] * (dx13 * i13)
    dy[8] = m[2] * (dy12 * i12) + m[3] * (dy13 * i13)
    dy[9] = m[3] * (dx23 * i23) - m[1] * (dx12 * i12)
    dy[10] = m[3] * (dy23 * i23) - m[1] * (dy12 * i12)
    dy[11] = (-m[1]) * (dx13 * i13) - m[2] * (dx23 * i23)
    dy[12] = (-m[1]) * (dy13 * i13) - m[2] * (dy23 * i23)
end
# p = (fi, fj, m_i, m_j, m_k, −M/M_p, m_out/2, 1/m_pair, E, m_i m_k, m_j m_k), from levicivita.jl.
# Every combination of constants is formed beforehand, and the energy term is written in three statements:
# the parser fails on its one-line form.
@taylorize function chart_parsed!(dw, w, p, t)
    r = w[1]^2 + w[2]^2
    qx = w[1]^2 - w[2]^2
    qy = 2 * (w[1] * w[2])
    dix = w[5] + p[1] * qx; diy = w[6] + p[1] * qy
    djx = w[5] - p[2] * qx; djy = w[6] - p[2] * qy
    si = dix^2 + diy^2
    sj = djx^2 + djy^2
    ci = si^(-1.5); cj = sj^(-1.5)
    ui = si^(-0.5); uj = sj^(-0.5)
    fx = p[5] * (cj * djx - ci * dix)
    fy = p[5] * (cj * djy - ci * diy)
    ax = p[6] * (p[3] * (ci * dix) + p[4] * (cj * djx))
    ay = p[6] * (p[3] * (ci * diy) + p[4] * (cj * djy))
    ke = p[7] * (w[7]^2 + w[8]^2)
    pot = p[10] * ui + p[11] * uj
    χ = p[8] * ((p[9] - ke) + pot)
    dw[1] = w[3]; dw[2] = w[4]
    dw[3] = 0.5 * (χ * w[1] + r * (w[1] * fx + w[2] * fy))
    dw[4] = 0.5 * (χ * w[2] + r * (w[1] * fy - w[2] * fx))
    dw[5] = r * w[7]; dw[6] = r * w[8]
    dw[7] = r * ax; dw[8] = r * ay
    dw[9] = r
end

"The right-hand side and parameters the Taylor package is given for a set of equations."
taylor_form(m::TaylorSeriesMethod, eq, ::Type{NT}) where {NT} = (wrap(eq), nothing)
function taylor_form(m::TaylorSeriesMethod, eq::PlainEquations, ::Type{NT}) where {NT}
    m.parsed ? (plain_parsed!, NT[eq.m...]) : (wrap(eq), nothing)
end
function taylor_form(m::TaylorSeriesMethod, eq::ChartEquations, ::Type{NT}) where {NT}
    c = eq.c
    m.parsed ? (chart_parsed!, NT[c.fi, c.fj, c.mi, c.mj, c.mk, -c.M / c.Mp, c.m_out / 2, 1 / c.m_pair, c.E, c.mi * c.mk, c.mj * c.mk]) : (wrap(eq), nothing)
end
function taylor_integrator(m::TaylorSeriesMethod, f!, y0::Vector{NT}, span, tol) where {NT}
    B = basetype(NT)
    rhs, par = taylor_form(m, f!, NT)
    i = SciMLBase.init(SciMLBase.ODEProblem(rhs, copy(y0), (zero(B), B(span)), par), TaylorMethod(m.order; parse_eqs = m.parsed); abstol = tol,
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
