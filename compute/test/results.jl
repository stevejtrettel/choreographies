# Every test row writes what it measured and the bound it was held to, one line per case, to
# output/compute/<folder>/<name>.txt, so results can be read later without rerunning: the library's tests
# to output/compute/tests/, a study's to output/compute/<study>/tests/ (compute/README.md §7).

const OUTPUT_COMPUTE = normpath(joinpath(@__DIR__, "..", "..", "output", "compute"))
const RESULTS = Ref{IO}(devnull)

function open_results(name::AbstractString; folder::AbstractString = "tests")
    dir = joinpath(OUTPUT_COMPUTE, folder)
    mkpath(dir)
    RESULTS[] = open(joinpath(dir, name * ".txt"), "w")
end
close_results() = (close(RESULTS[]); RESULTS[] = devnull)

"Record one case of one row: the measured number, the bound, and whether it passed. Returns pass."
function record(row::AbstractString, case::AbstractString, measured, bound)
    pass = measured <= bound
    println(RESULTS[], row, "\t", case, "\tmeasured ", Float64(measured), "\tbound ", Float64(bound), "\t", pass ? "pass" : "FAIL")
    flush(RESULTS[]); pass
end

"Record a row that is a yes/no fact."
function record(row::AbstractString, case::AbstractString, ok::Bool)
    println(RESULTS[], row, "\t", case, "\t", ok ? "pass" : "FAIL")
    flush(RESULTS[]); ok
end
