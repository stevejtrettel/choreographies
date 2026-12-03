# Tests of src/numbers.jl. Truths come from exact rational arithmetic and from differences in 256-bit
# arithmetic of plain expressions; none comes from the Dual code.

using Test, DoubleFloats
using ThreeBody: Dual, value, derivs

setprecision(BigFloat, 256)
const TYPES = (Float64, Double64)
ulp(::Type{T}) where {T} = Float64(eps(T))

@testset "numbers" begin

    # --- row 1: each operation on exactly representable inputs, against exact rational arithmetic ---------
    @testset "operations against exact rationals" begin
        for T in TYPES
            # values and derivatives are small dyadic rationals, so +, −, × are exact in T
            av, ad = 3 // 4, (1 // 2, -1 // 4)
            bv, bd = 5 // 8, (1 // 8, 3 // 2)
            a = Dual{2,T}(T(av), T.(ad)); b = Dual{2,T}(T(bv), T.(bd))
            exact(x, v, d) = value(x) == T(v) && all(derivs(x) .== T.(d))

            @test record("numbers 1", "$T +", exact(a + b, av + bv, ad .+ bd))
            @test record("numbers 1", "$T -", exact(a - b, av - bv, ad .- bd))
            @test record("numbers 1", "$T *", exact(a * b, av * bv, ad .* bv .+ av .* bd))
            @test record("numbers 1", "$T unary -", exact(-a, -av, .-ad))
            # a plain number on either side
            @test record("numbers 1", "$T dual + plain", exact(a + 2, av + 2, ad))
            @test record("numbers 1", "$T plain + dual", exact(2 + a, av + 2, ad))
            @test record("numbers 1", "$T dual - plain", exact(a - 2, av - 2, ad))
            @test record("numbers 1", "$T plain - dual", exact(2 - a, 2 - av, .-ad))
            @test record("numbers 1", "$T dual * plain", exact(a * 3, av * 3, ad .* 3))
            @test record("numbers 1", "$T plain * dual", exact(3 * a, av * 3, ad .* 3))
            @test record("numbers 1", "$T dual / plain", exact(a / 4, av / 4, ad ./ 4))

            # ÷: value within 1 ulp relative; each derivative within 4 ulp × the sum of |its terms|
            q = a / b
            qv = av / bv
            @test record("numbers 1", "$T / value", abs(BigFloat(value(q)) - BigFloat(qv)) / abs(BigFloat(qv)), ulp(T))
            for n in 1:2
                truth = (ad[n] * bv - av * bd[n]) / bv^2
                terms = abs(ad[n] / bv) + abs(av * bd[n] / bv^2)
                @test record("numbers 1", "$T / derivative $n", abs(BigFloat(derivs(q)[n]) - BigFloat(truth)), 4 * ulp(T) * BigFloat(terms))
            end
            p = 2 / b                                   # plain ÷ dual
            for n in 1:2
                truth = -2 * bd[n] / bv^2
                @test record("numbers 1", "$T plain / dual derivative $n", abs(BigFloat(derivs(p)[n]) - BigFloat(truth)), 4 * ulp(T) * abs(BigFloat(truth)))
            end

            # √ of a perfect square: 9/16 → 3/4, derivative c′ / (2 · 3/4)
            cv, cd = 9 // 16, (1 // 2, -3 // 8)
            s = sqrt(Dual{2,T}(T(cv), T.(cd)))
            @test record("numbers 1", "$T sqrt value", value(s) == T(3 // 4))
            for n in 1:2
                truth = cd[n] / (2 * (3 // 4))
                @test record("numbers 1", "$T sqrt derivative $n", abs(BigFloat(derivs(s)[n]) - BigFloat(truth)), 4 * ulp(T) * abs(BigFloat(truth)))
            end
        end
    end

    # --- row 2: conventions at special points ------------------------------------------------------------
    @testset "conventions" begin
        D = Dual{2,Float64}
        z0 = D(0.0, (0.0, 0.0)); z1 = D(0.0, (1.0, 0.0))
        @test record("numbers 2", "sqrt(0) with zero derivatives", value(sqrt(z0)) == 0.0 && derivs(sqrt(z0)) == (0.0, 0.0))
        @test record("numbers 2", "sqrt(0) with a nonzero derivative raises", try sqrt(z1); false catch e; e isa DomainError end)
        @test record("numbers 2", "abs at 0 leaves derivatives", derivs(abs(z1)) == (1.0, 0.0))
        @test record("numbers 2", "abs of a negative value", abs(D(-2.0, (1.0, -3.0))) === D(2.0, (-1.0, 3.0)))
        x = D(1.5, (1.0, 0.0)); y = D(1.5, (0.0, 1.0))
        @test record("numbers 2", "min of equal values is the first", min(x, y) === x && min(y, x) === y)
        @test record("numbers 2", "max of equal values is the first", max(x, y) === x && max(y, x) === y)
        lo = D(1.0, (2.0, 3.0))
        @test record("numbers 2", "min, max by value", min(lo, x) === lo && max(lo, x) === x && min(x, lo) === lo && max(x, lo) === x)
        @test record("numbers 2", "division by zero follows IEEE", isinf(value(x / z0)) && !isfinite(x / z0))
        @test record("numbers 2", "comparisons use values", (x == y) && !(x < y) && (lo < x) && (lo <= x) && isless(lo, x))
        @test record("numbers 2", "isnan, isfinite use values", isnan(D(NaN, (0.0, 0.0))) && isfinite(D(1.0, (Inf, 0.0))))
        @test record("numbers 2", "zero, one", value(zero(D)) == 0.0 && value(one(D)) == 1.0 && derivs(one(D)) == (0.0, 0.0))
        @test record("numbers 2", "conversion from Int and Float64", D(3) === D(3.0, (0.0, 0.0)) && convert(D, 0.5) === D(0.5, (0.0, 0.0)))
    end

    # --- rows 3, 4: random expressions ---------------------------------------------------------------------
    # A fixed linear congruential generator, so the expressions are the same on every Julia version.
    mutable struct Lcg; s::UInt64; end
    next!(g::Lcg) = (g.s = g.s * 6364136223846793005 + 1442695040888963407; g.s >> 33)
    unit!(g::Lcg) = Float64(next!(g)) / 2.0^31                       # in [0, 1)

    # An expression tree over two inputs x1, x2 ∈ [1/2, 2]. Nodes: 0 input, 1 +, 2 −, 3 ×, 4 ÷, 5 √.
    # The divisor of ÷ and the argument of √ are made positive as (e² + 1/2), a dyadic shift.
    struct Node; op::Int; i::Int; l::Union{Node,Nothing}; r::Union{Node,Nothing}; end
    function tree!(g::Lcg, depth::Int)
        (depth == 0 || unit!(g) < 0.15) && return Node(0, 1 + Int(next!(g) % 2), nothing, nothing)
        op = 1 + Int(next!(g) % 5)
        op == 5 ? Node(5, 0, tree!(g, depth - 1), nothing) : Node(op, 0, tree!(g, depth - 1), tree!(g, depth - 1))
    end
    half(x) = one(x) / 2
    function evaluate(n::Node, x)
        n.op == 0 && return x[n.i]
        a = evaluate(n.l, x)
        n.op == 5 && return sqrt(a * a + half(a))
        b = evaluate(n.r, x)
        n.op == 1 ? a + b : n.op == 2 ? a - b : n.op == 3 ? a * b : a / (b * b + half(b))
    end

    # The sum of the absolute values of the terms of each derivative, by the rules of differentiation
    # written here in the test (value, g) with g ≥ 0 per input; used only to scale the tolerance.
    function magnitude(n::Node, x::Vector{BigFloat})
        n.op == 0 && return (x[n.i], ntuple(k -> k == n.i ? big(1.0) : big(0.0), 2))
        a, ga = magnitude(n.l, x)
        sq(v, g) = (v * v + big(0.5), g .* (2 * abs(v)))
        if n.op == 5
            s, gs = sq(a, ga); return (sqrt(s), gs ./ (2 * sqrt(s)))
        end
        b, gb = magnitude(n.r, x)
        n.op == 1 && return (a + b, ga .+ gb)
        n.op == 2 && return (a - b, ga .+ gb)
        n.op == 3 && return (a * b, ga .* abs(b) .+ abs(a) .* gb)
        d, gd = sq(b, gb)
        (a / d, ga ./ d .+ abs(a) .* gd ./ d^2)
    end

    @testset "random expressions" begin
        g = Lcg(20261123); h = big(10.0)^-30
        worst = Dict(T => 0.0 for T in TYPES); bits = Dict(T => true for T in TYPES); count = 0
        while count < 2000
            t = tree!(g, 6)
            x = [0.5 + 1.5 * unit!(g), 0.5 + 1.5 * unit!(g)]
            xb = BigFloat.(x)
            _, mag = magnitude(t, xb)
            # central differences of the plain expression in 256-bit
            truth = ntuple(2) do k
                e = [j == k ? h : big(0.0) for j in 1:2]
                (evaluate(t, xb .+ e) - evaluate(t, xb .- e)) / (2h)
            end
            all(m -> m > 0, mag) || continue               # an input that does not appear: nothing to test
            count += 1
            for T in TYPES
                xd = [Dual{2,T}(T(x[1]), (one(T), zero(T))), Dual{2,T}(T(x[2]), (zero(T), one(T)))]
                r = evaluate(t, xd)
                bits[T] &= value(r) === evaluate(t, T.(x))
                for k in 1:2
                    worst[T] = max(worst[T], Float64(abs(BigFloat(derivs(r)[k]) - truth[k]) / mag[k]))
                end
            end
        end
        @test record("numbers 3", "Float64: worst derivative error / sum of |terms|, 2000 expressions", worst[Float64], 1e-12)
        @test record("numbers 3", "Double64: worst derivative error / sum of |terms|, 2000 expressions", worst[Double64], 1e-28)
        @test record("numbers 4", "Float64: values identical in every bit to the plain computation", bits[Float64])
        @test record("numbers 4", "Double64: values identical in every bit to the plain computation", bits[Double64])
    end

    # --- row 5: the source uses nothing that could change results between runs or hide a complex type ----
    @testset "source search" begin
        src = joinpath(@__DIR__, "..", "..", "src")
        text = join(read(joinpath(d, f), String) for (d, _, fs) in walkdir(src) for f in fs if endswith(f, ".jl"))
        code = join(filter(l -> !startswith(strip(l), "#"), split(text, "\n")), "\n")
        for word in ("muladd", "@fastmath", "@simd", "Complex", "fma(")
            @test record("numbers 5", "source does not contain $word", !occursin(word, code))
        end
    end
end
