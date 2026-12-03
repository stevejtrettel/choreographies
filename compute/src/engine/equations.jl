# What the engine asks of a set of equations. Nothing here is particular to any system.
#
#   eq(dy, y)            the right-hand side dy/ds at the state y (s the independent variable); every
#                        integrator can use this
#   restricted_form(eq)  optional: (f!, p), with f!(dy, y, p, s) the same right-hand side written in the
#                        restricted form of TaylorIntegration's @taylorize, and p its constants (a tuple),
#                        so that eq(dy, y) == f!(dy, y, p, s). The Taylor method then uses the package's
#                        fast path on f! (see integrators/taylor.jl). `nothing` if there is none.
#
# A model provides f! once and defines eq(dy, y) through it, so every integrator integrates the same
# equations.

export restricted_form

restricted_form(eq) = nothing
