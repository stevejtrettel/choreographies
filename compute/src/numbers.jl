# Numbers: a value that carries first derivatives.
#
# Dual{N,T} holds a value of type T and N derivatives. Every operation computes its value part with the
# same operation, in the same order, as plain arithmetic in T, so the value of a computation done in
# Dual{N,T} is identical in every bit to the same computation done in T.
#
# Defined: construction, `value`, `derivs`; conversion and promotion from plain real numbers; zero, one;
# + − × ÷ (two Duals, or a Dual and a plain number in either order); unary −; sqrt; abs; min; max;
# comparisons; isfinite; isnan. Powers are written as products by the caller.
#
# Conventions at special points:
#   sqrt of a value 0: result 0 with derivatives 0 if all derivatives are 0; otherwise an error.
#   abs at value 0: the argument unchanged.
#   min, max of equal values: the first argument.
#   division by a value 0: IEEE arithmetic (infinite or NaN), no error.
#   comparisons, min, max, abs, isfinite, isnan look at values only.

export Dual, value, derivs, basetype

struct Dual{N,T<:Real} <: Real
    v::T
    d::NTuple{N,T}
end

"A plain number as a Dual with zero derivatives."
Dual{N,T}(x::Real) where {N,T<:Real} = Dual{N,T}(convert(T, x), ntuple(_ -> zero(T), Val(N)))
Dual{N,T}(x::Dual{N,T}) where {N,T<:Real} = x

"The number type underneath: T for a plain T, T for Dual{N,T}."
basetype(::Type{T}) where {T} = T
basetype(::Type{Dual{N,T}}) where {N,T} = T

"The value part. For a plain number, the number itself."
value(x::Dual) = x.v
value(x::Real) = x

"The derivative parts, as a tuple. For a plain number, an empty tuple."
derivs(x::Dual) = x.d
derivs(x::Real) = ()

Base.convert(::Type{Dual{N,T}}, x::Dual{N,T}) where {N,T<:Real} = x
Base.convert(::Type{Dual{N,T}}, x::Real) where {N,T<:Real} = Dual{N,T}(x)
Base.promote_rule(::Type{Dual{N,T}}, ::Type{S}) where {N,T<:Real,S<:Real} = Dual{N,T}
Base.promote_rule(::Type{Dual{N,T}}, ::Type{Dual{N,T}}) where {N,T<:Real} = Dual{N,T}

Base.zero(::Type{Dual{N,T}}) where {N,T<:Real} = Dual{N,T}(zero(T))
Base.one(::Type{Dual{N,T}}) where {N,T<:Real} = Dual{N,T}(one(T))
Base.zero(x::Dual) = zero(typeof(x))
Base.one(x::Dual) = one(typeof(x))

# --- arithmetic ---------------------------------------------------------------------------------------

Base.:+(a::Dual{N,T}, b::Dual{N,T}) where {N,T} = Dual{N,T}(a.v + b.v, a.d .+ b.d)
Base.:-(a::Dual{N,T}, b::Dual{N,T}) where {N,T} = Dual{N,T}(a.v - b.v, a.d .- b.d)
Base.:-(a::Dual{N,T}) where {N,T} = Dual{N,T}(-a.v, .-a.d)
Base.:+(a::Dual) = a

# (a b)′ = a′ b + a b′
Base.:*(a::Dual{N,T}, b::Dual{N,T}) where {N,T} = Dual{N,T}(a.v * b.v, a.d .* b.v .+ a.v .* b.d)

# (a / b)′ = (a′ − (a / b) b′) / b
function Base.:/(a::Dual{N,T}, b::Dual{N,T}) where {N,T}
    q = a.v / b.v
    Dual{N,T}(q, (a.d .- q .* b.d) ./ b.v)
end

# (√a)′ = a′ / (2 √a)
function Base.sqrt(a::Dual{N,T}) where {N,T}
    if iszero(a.v)
        all(iszero, a.d) || throw(DomainError(a, "sqrt of a zero value with a nonzero derivative"))
        return Dual{N,T}(sqrt(a.v), a.d)
    end
    s = sqrt(a.v)
    Dual{N,T}(s, a.d ./ (2 * s))
end

Base.abs(a::Dual) = a.v < 0 ? -a : a
Base.min(a::Dual{N,T}, b::Dual{N,T}) where {N,T} = b.v < a.v ? b : a
Base.max(a::Dual{N,T}, b::Dual{N,T}) where {N,T} = b.v > a.v ? b : a

# --- comparisons and predicates, on values --------------------------------------------------------------

Base.:(==)(a::Dual{N,T}, b::Dual{N,T}) where {N,T} = a.v == b.v
Base.:<(a::Dual{N,T}, b::Dual{N,T}) where {N,T} = a.v < b.v
Base.:<=(a::Dual{N,T}, b::Dual{N,T}) where {N,T} = a.v <= b.v
Base.isless(a::Dual{N,T}, b::Dual{N,T}) where {N,T} = isless(a.v, b.v)
Base.isfinite(a::Dual) = isfinite(a.v)
Base.isnan(a::Dual) = isnan(a.v)
Base.iszero(a::Dual) = iszero(a.v)
