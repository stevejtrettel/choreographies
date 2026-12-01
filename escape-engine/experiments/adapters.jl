# Experiments only: the candidates that were compared with the chosen integrators, as methods for the run
# loop. The chosen ones (Vern9, Taylor) and the common adapter now live in src/integrators/.
#   Own()                      the engine's hand-written DOP853 (retired as a candidate)
#   Lib(alg, name)             an algorithm of the common ODE interface (DP8, Feagin12/14, ...)
#   TaylorLib(order, parsed)   the Taylor package
#   Fresh(method)              the same method without reuse of integrators between legs

using EscapeEngine, DoubleFloats
using OrdinaryDiffEq, OrdinaryDiffEqHighOrderRK, OrdinaryDiffEqFeagin
import ForwardDiff
import EscapeEngine: open_leg, advance!, elapsed, current, flow

Lib(alg, name) = CommonMethod(alg)
TaylorLib(order, parsed) = TaylorSeriesMethod(order, parsed)

struct Own end
struct OwnLeg{S}
    s::S
end
own_stepper(f!, y0::Vector{NT}, tol) where {NT} = EscapeEngine.Stepper((dy, t, y) -> f!(dy, y), zero(NT), copy(y0), tol)
open_leg(::Own, f!, y0, tol) = OwnLeg(own_stepper(f!, y0, tol))
advance!(l::OwnLeg) = EscapeEngine.step!(l.s) === :ok
elapsed(l::OwnLeg) = value(l.s.w)
current(l::OwnLeg) = l.s.y
function flow(::Own, f!, y0, Δ, tol)
    s = own_stepper(f!, y0, tol)
    while value(s.w) < Δ
        EscapeEngine.step!(s) === :ok || error("own stepper gave up inside flow")
    end
    status, _, y = EscapeEngine.land(s, Δ)
    status === :ok || error("own stepper landing: $status")
    y
end

struct Fresh{M}
    m::M
end
open_leg(f::Fresh, f!, y0, tol) = open_leg(f.m, f!, y0, tol)
flow(f::Fresh, f!, y0, Δ, tol) = flow(f.m, f!, y0, Δ, tol)

candidates() = Any[("ours DOP853", Own()), ("DP8", Lib(DP8(), "DP8")), ("Vern9", Lib(Vern9(), "Vern9")),
                   ("Feagin12", Lib(Feagin12(), "Feagin12")), ("Feagin14", Lib(Feagin14(), "Feagin14")),
                   ("Taylor 20", TaylorLib(20, true))]
