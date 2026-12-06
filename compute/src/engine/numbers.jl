# Numbers. A run's numbers are a plain real type T (Float64, Double64, BigFloat, …) or, to carry first
# derivatives, ForwardDiff's numbers over T. Their values are those of the plain computation in T, in every
# bit, for the operations the library uses (+ − × ÷ √; test/fast/numbers.jl, row 4).

import ForwardDiff
export value, derivs, basetype

"The number type underneath: T for a plain T, and for a ForwardDiff number over T."
basetype(::Type{T}) where {T} = T
basetype(::Type{ForwardDiff.Dual{G,V,N}}) where {G,V,N} = V

"The value part. For a plain number, the number itself."
value(x::Real) = x
value(x::ForwardDiff.Dual) = ForwardDiff.value(x)

"The derivative parts, as a tuple. For a plain number, an empty tuple."
derivs(x::Real) = ()
derivs(x::ForwardDiff.Dual) = Tuple(ForwardDiff.partials(x))
