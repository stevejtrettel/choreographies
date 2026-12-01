# The integrator for double precision: Verner's ninth-order Runge–Kutta method, from OrdinaryDiffEq.

import OrdinaryDiffEqVerner
export Vern9Method

Vern9Method() = CommonMethod(OrdinaryDiffEqVerner.Vern9())
