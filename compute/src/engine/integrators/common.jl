# Any integrator behind Julia's common ODE interface, as a method for the run loop (see run.jl).
# One integrator object is created per kind of leg and reused: the equations sit in a box that is the
# integrator's parameter, so a later leg puts its own equations (same kind, new constants) into it.

import SciMLBase
import DiffEqBase, OrdinaryDiffEqCore        # the solver machinery behind the interface
export CommonMethod

"The algorithm `alg` of the common ODE interface, with one tolerance for absolute and relative error."
struct CommonMethod{A}
    alg::A
end

wrap(f!) = (du, u, p, t) -> f!(du, u)
boxed_rhs!(du, u, p, t) = p[](du, u)

function open_leg(m::CommonMethod, f!, y0::Vector{NT}, tol) where {NT}
    B = basetype(NT)
    SciMLBase.init(SciMLBase.ODEProblem(boxed_rhs!, copy(y0), (zero(B), B(1e12)), Ref(f!)), m.alg; abstol = tol, reltol = tol,
                   save_everystep = false, save_start = false, save_end = false, maxiters = typemax(Int))
end
function reopen!(i::SciMLBase.DEIntegrator, m::CommonMethod, f!, y0, tol)
    i.p[] = f!
    SciMLBase.reinit!(i, y0; erase_sol = true, reset_dt = true)
    i
end
# A package that gives up inside a step may throw an ErrorException instead of setting a return code (the
# Taylor package, on a NaN step length, at a collision of the plain equations: 2026-12-03). Such a failure
# is reported as a failed step, so that a run ends with a status. The cost: an ErrorException from a bug
# in the equations themselves is reported the same way, as :method_failed, not as a crash.
function advance!(i::SciMLBase.DEIntegrator)
    before = i.t
    try
        SciMLBase.step!(i)
    catch ex
        ex isa ErrorException || rethrow()
        return false
    end
    i.t > before || return false             # a step that goes nowhere: the method has stalled
    i.sol.retcode == SciMLBase.ReturnCode.Default || SciMLBase.successful_retcode(i.sol.retcode)
end
elapsed(i::SciMLBase.DEIntegrator) = i.t
current(i::SciMLBase.DEIntegrator) = i.u
function flow(m::CommonMethod, f!, y0, Δ, tol)
    sol = try
        SciMLBase.solve(SciMLBase.ODEProblem(wrap(f!), copy(y0), (zero(Δ), Δ)), m.alg; abstol = tol, reltol = tol,
                        save_everystep = false, save_start = false, maxiters = 10^8)
    catch ex
        ex isa ErrorException || rethrow()
        return nothing                                  # as in advance!
    end
    sol.t[end] == Δ || return nothing
    sol.u[end]
end
