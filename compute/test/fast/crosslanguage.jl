# The cross-language test: final states computed by the TypeScript library (test/fixtures/cross-language.txt,
# written by scripts/cross-language-fixture.ts), checked against a double-double reference computed here,
# and Julia's own double run checked against the same reference. The two libraries share no code; this
# compares solutions, not algorithms. The file carries the start states, so both begin from the same bits.
#
# Reference: Taylor, order 30, double-double, tolerance 1e-28, with chart switching (SwitchingLeviCivita).
# The charts need the centre of mass at rest at the origin: the start is moved there (its momentum is zero)
# and the end state moved back. Julia's run: Vern9, double, tolerance 1e-13, the same way.
#
# Measured when written (2026-12-02), largest error in any component of the final state:
#   start                     TS (charts)  TS (plain)  Julia Vern9   bound
#   figure-eight, 1 period    4.2e-12      4.2e-12     1.7e-14       5e-11
#   Li–Liao F1, 1 period      2.3e-10      2.0e-10     1.3e-11       3e-9
#   Li–Liao F10, 1 period     4.7e-9       (none)      4.7e-9        5e-8    (16 chart changes)
#   escape-test start, 6.5    9.5e-12      (none)      6.8e-12       1e-10   (close approaches)
# The bound is about 10× the largest measured error. The reference: tolerance 1e-26 against 1e-28 differs
# by ≤ 4.3e-23; with no charts (where that run gets through: all but the escape-test start) by ≤ 9.3e-18;
# moving the escape-test start to the origin (its centre is 7.4e-17 off) changes it by 7.4e-17.
# Both libraries made the same number of chart changes in every case (not tested: a count can change
# with a rounding near the switching threshold).

using Test, DoubleFloats
using ThreeBody

@testset "cross-language" begin
    FIXTURE = joinpath(@__DIR__, "..", "..", "..", "test", "fixtures", "cross-language.txt")
    BOUND = Dict("figure-eight / Figure-eight" => 5e-11, "li-liao-2018-free-fall / F1 (1, 0.8, 0.8)" => 3e-9,
                 "li-liao-2018-free-fall / F10 (1, 1, 1)" => 5e-8, "escape-test start" => 1e-10)
    nums(s) = parse.(Float64, split(s))

    # a run with charts from the start moved to the centre-of-mass frame; the end state moved back
    function centred_run(method, ::Type{NT}, y0, m, tend, tol) where {NT}
        # (the centre in the run's own number type: SwitchingLeviCivita checks it to 64 ε of that type)
        mm = NT.(m); y = NT.(y0)
        centre = [sum(mm[i] * y[2i-2+d] for i in 1:3) / sum(mm) for d in 1:2]
        momentum = [sum(m[i] * y0[6+2i-2+d] for i in 1:3) for d in 1:2]
        for i in 1:3, d in 1:2; y[2i-2+d] -= centre[d]; end
        r = run_to(method, y, PlainEquations(Tuple(mm)), tend, tol; regularization = SwitchingLeviCivita())
        for i in 1:3, d in 1:2; r.y[2i-2+d] += centre[d]; end
        (; r.status, r.y, at_rest = all(iszero, momentum))
    end
    error_of(y, ref) = Float64(maximum(abs.(Double64.(y) .- ref)))

    runs = [split(l, ";") for l in eachline(FIXTURE) if !startswith(l, "#") && !isempty(l)]
    @test record("cross 0", "fixture: $(length(runs)) runs, each start with a bound", !isempty(runs) && all(haskey(BOUND, r[1]) for r in runs))
    references = Dict{String,Vector{Double64}}()
    for r in runs
        name, how = r[1], r[2]
        tend = parse(Float64, r[4]); m = nums(r[5]); y0 = nums(r[6]); y = nums(r[7])
        bound = get(BOUND, name, 0.0)
        if !haskey(references, name)
            ref = centred_run(TaylorSeriesMethod(30), Double64, y0, m, tend, 1e-28)
            @test record("cross 1", "$name: momentum zero, reference status ok", ref.at_rest && ref.status === :ok)
            references[name] = ref.y
            julia = centred_run(Vern9Method(), Float64, y0, m, tend, 1e-13)
            @test record("cross 2", "$name: Julia Vern9 double, error at the end", julia.status === :ok ? error_of(julia.y, ref.y) : Inf, bound)
        end
        @test record("cross 3", "$name: TypeScript ($how), error at the end", error_of(y, references[name]), bound)
    end
end
