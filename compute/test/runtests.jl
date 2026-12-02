# Fast tests: run on every change.   julia --project=compute compute/test/runtests.jl   (or npm run test:julia)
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
            include("fast/startmap.jl")
            include("fast/reference.jl")
            include("fast/tableau.jl")
            include("fast/levicivita.jl")
            include("fast/loop.jl")
            include("fast/stretch.jl")
            include("fast/escape.jl")
            include("fast/verdict.jl")
            include("fast/runner.jl")
            include("fast/refine.jl")
            include("fast/domains.jl")
            include("fast/labels.jl")
        end
    end
finally
    close_results()
end
