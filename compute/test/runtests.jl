# The library's tests (ThreeBody). Fast tests: run on every change.
#   julia --project=compute compute/test/runtests.jl   (npm run test:julia runs these and the studies' tests)
# Slow tests (at the gate of each step): the same command with the argument `slow`. They take minutes,
# mostly compiling the integrators for each number type.

using Pkg
Pkg.activate(joinpath(@__DIR__, ".."); io = devnull)
using Test
include("results.jl")

const SLOW = "slow" in ARGS
open_results(SLOW ? "slow" : "fast")
try
    if SLOW
        @testset "slow" begin
            include("fast/reference.jl")
            include("slow/run.jl")
        end
    else
        @testset "fast" begin
            include("fast/numbers.jl")
            include("fast/reference.jl")
            include("fast/truths.jl")
            include("fast/cartesian.jl")
            include("fast/levicivita.jl")
            include("fast/taylorform.jl")
            include("fast/taylorchanges.jl")
            include("fast/loop.jl")
            include("fast/collision.jl")
            include("fast/failures.jl")
            include("fast/invariance.jl")
            include("fast/crosslanguage.jl")
        end
    end
finally
    close_results()
end
