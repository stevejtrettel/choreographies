# Tests of src/engine/numbers.jl: the numbers runs carry derivatives in (ForwardDiff's). Truths come from
# differences in 256-bit arithmetic of plain expressions. Rows 1 and 2, which tested the library's own
# Dual type, went with it (step 3.4, 2026-12-02).
#
# Bounds (measured 2026-12-03): row 3 about 10× the measured worst error, relative to the sum of the
# |terms| of each derivative: 2.1e-14 (95 ε) in double, 1.6e-30 (33 ε) in double-double. Expressions
# of depth 6 have no short count of operations to bound from.

using Test, DoubleFloats
using ThreeBody: value, derivs
import ForwardDiff

setprecision(BigFloat, 256)
const TYPES = (Float64, Double64)

@testset "numbers" begin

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
                xd = [ForwardDiff.Dual{Nothing}(T(x[1]), one(T), zero(T)), ForwardDiff.Dual{Nothing}(T(x[2]), zero(T), one(T))]
                r = evaluate(t, xd)
                bits[T] &= value(r) === evaluate(t, T.(x))
                for k in 1:2
                    worst[T] = max(worst[T], Float64(abs(BigFloat(derivs(r)[k]) - truth[k]) / mag[k]))
                end
            end
        end
        @test record("numbers 3", "Float64: worst derivative error / sum of |terms|, 2000 expressions", worst[Float64], 2e-13)
        @test record("numbers 3", "Double64: worst derivative error / sum of |terms|, 2000 expressions", worst[Double64], 2e-29)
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
