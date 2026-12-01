# Derivatives in a run are carried by ForwardDiff's numbers, which the library integrators accept.
# This file lets the engine's equations run on them, and converts a start state to them.

import ForwardDiff
export carried

basetype(::Type{ForwardDiff.Dual{G,V,N}}) where {G,V,N} = V
value(x::ForwardDiff.Dual) = ForwardDiff.value(x)
derivs(x::ForwardDiff.Dual) = Tuple(ForwardDiff.partials(x))

"A start state with derivative parts (from `start_state(...; derivatives = true)`) as ForwardDiff numbers."
carried(y::Vector{Dual{N,T}}) where {N,T} = [ForwardDiff.Dual{Nothing}(x.v, x.d...) for x in y]
