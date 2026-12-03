# The escape study's tests. Run on every change:
#   julia --project=compute/studies/escape compute/studies/escape/test/runtests.jl   (or npm run test:julia)
# They share the library's test helpers: results recording (test/results.jl) and the closed-form
# references (test/fast/reference.jl).

using Pkg
Pkg.activate(joinpath(@__DIR__, ".."); io = devnull)
using Test
const LIBRARY_TEST = joinpath(@__DIR__, "..", "..", "..", "test")
include(joinpath(LIBRARY_TEST, "results.jl"))

open_results("fast"; folder = joinpath("escape", "tests"))
try
    @testset "escape (fast)" begin
        include(joinpath(LIBRARY_TEST, "fast", "reference.jl"))
        include("fast/startmap.jl")
        include("fast/stretch.jl")
        include("fast/escape.jl")
        include("fast/verdict.jl")
        include("fast/runner.jl")
        include("fast/refine.jl")
        include("fast/domains.jl")
        include("fast/labels.jl")

        # the same source search as the library's (test/fast/numbers.jl, row 5), on this study's source
        @testset "source search" begin
            src = joinpath(@__DIR__, "..", "src")
            text = join(read(joinpath(src, f), String) for f in readdir(src) if endswith(f, ".jl"))
            code = join(filter(l -> !startswith(strip(l), "#"), split(text, "\n")), "\n")
            for word in ("muladd", "@fastmath", "@simd", "Complex", "fma(")
                @test record("escape source", "source does not contain $word", !occursin(word, code))
            end
        end
    end
finally
    close_results()
end
