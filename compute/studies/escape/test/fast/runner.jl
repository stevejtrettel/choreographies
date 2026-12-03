# The runner: results in the file equal direct calls, a second call runs nothing, an interrupted file is
# continued, other settings are refused.

using Test
using ThreeBody, Escape

@testset "runner" begin
    M = (1, 1, 1)
    names = [reduce_name(6, a, b) for (a, b) in ((2, -3), (1, -1), (3, -2), (5, -3), (8, -5), (4, -5), (6, -7), (9, -4))]
    rule = EscapeRule(tmax = 60.0, stretch_limit = 1e4)      # short and strict, so that these 8 starts give all three verdicts
    dir = mktempdir(); path = joinpath(dir, "sub", "results.txt")

    @test record("runner 1", "first call runs all 8 starts", run_many(names, path; rule) == (8, 0))
    settings, rows = read_results(path)
    @test record("runner 1", "the file has a settings line and 8 results, one per start", startswith(settings, "# escape-engine run:") && length(rows) == 8 && Set(r.name for r in rows) == Set(names))
    same = true
    for r in rows
        d = decide(Vern9Method(), carried(start_state(r.name, M, Float64; derivatives = true)), M, 1e-12; rule)
        same &= r.outcome === d.outcome && r.body == d.body && r.t == d.t && r.steps == d.steps && isequal(r.largest_stretch, d.largest_stretch) &&
                isequal(r.Λ, d.Λ) && isequal(r.E_star, d.E_star) && isequal(r.dE_star, d.dE_star) && r.closest == d.closest && isequal(r.stretch, d.stretch)
    end
    @test record("runner 1", "every saved result equals a direct call, in every bit", same)
    @test record("runner 1", "the 8 starts include escaped, uncertain and undecided", Set(r.outcome for r in rows) == Set((:escaped, :uncertain, :undecided)))

    before = read(path, String)
    @test record("runner 2", "a second call runs nothing and leaves the file unchanged", run_many(names, path; rule) == (0, 8) && read(path, String) == before)

    # an interruption: the file loses its last two results and half of the one before
    lines = split(before, '\n'; keepempty = false)
    write(path, join(lines[1:7], '\n') * "\n" * lines[8][1:20])
    @test record("runner 3", "after an interruption the missing 3 starts are run", run_many(names, path; rule) == (3, 5))
    _, again = read_results(path)
    @test record("runner 3", "and the file again holds each start once, with the same results",
                 length(again) == 8 && Set(r.name for r in again) == Set(names) &&
                 all(any(isequal(a, b) for b in [(; r..., seconds = 0.0) for r in rows]) for a in [(; r..., seconds = 0.0) for r in again]))

    @test record("runner 4", "other settings on the same file are refused", (try run_many(names, path; rule = EscapeRule(tmax = 61.0, stretch_limit = 1e4)); false catch err; err isa ErrorException end))
    @test record("runner 4", "more starts with the same settings: only the new ones are run", run_many(vcat(names, [reduce_name(6, 10, -3)]), path; rule) == (1, 8))

    # without derivatives, in another file
    plain = joinpath(dir, "plain.txt")
    run_many(names[1:3], plain; rule, derivatives = false)
    _, p = read_results(plain)
    @test record("runner 5", "without derivatives: results saved, stretch not reported", length(p) == 3 && all(isnan(r.largest_stretch) for r in p))
end
