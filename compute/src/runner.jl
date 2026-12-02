# The runner: many starts through the per-start program, on all threads, every result saved as it finishes.
#
# The file is plain text. Its first line records every setting; the second names the columns; then one line
# per start, in the order the starts finished. Numbers are written so that they read back exactly.
# A start already in the file is not run again, so an interrupted run is continued by calling again with
# the same arguments. Calling with different settings on an existing file is an error.
# Workers take starts from a shared queue; one task writes. A start whose run throws is recorded with the
# outcome "error". Not provided: a lock against two runners writing the same file.

export run_many, read_results

const RESULT_COLUMNS = "L a b outcome body t status steps legs chart_steps closest stretch stretch_small sideways largest_stretch Lambda eps E_star dE_star_du dE_star_dv seconds"
# with `extras = true` four more fields follow: the number of syzygies, the bound-pair label (src/labels.jl), and the
# semi-axis and eccentricity of the pair left behind (NaN unless escaped)
const EXTRA_COLUMNS = " syzygies label a_pair e_pair"

method_label(m::CommonMethod) = string(nameof(typeof(m.alg)))
method_label(m::TaylorSeriesMethod) = "Taylor$(m.order)"
method_label(m) = string(nameof(typeof(m)))

function settings_line(method, numbers, derivatives, tol, rule::EscapeRule, masses, maxsteps, extras::Bool = false)
    "# escape-engine run: method=$(method_label(method)) numbers=$(numbers) derivatives=$(derivatives) tol=$(tol) " *
    "ratio=$(rule.ratio) margin=$(rule.margin) stretch_limit=$(rule.stretch_limit) tmax=$(rule.tmax) masses=$(masses) maxsteps=$(maxsteps)" *
    (extras ? " extras=true" : "")          # written only when on, so files made without extras keep their settings line
end

function result_line(n::LatticeName, r, seconds, extras::Bool = false)
    line = join((n.L, n.a, n.b, r.outcome, r.body, repr(r.t), r.status, r.steps, r.legs, r.chart_steps, repr(r.closest), repr(r.stretch),
          repr(r.stretch_small), repr(r.sideways), repr(r.largest_stretch), repr(r.Λ), repr(r.ε), repr(r.E_star), repr(r.dE_star[1]),
          repr(r.dE_star[2]), repr(round(seconds, digits = 5))), ' ')
    extras ? string(line, ' ', r.syzygies, ' ', r.label, ' ', repr(r.a_pair), ' ', repr(r.e_pair)) : line
end
function error_line(n::LatticeName, err, seconds, extras::Bool = false)
    line = join((n.L, n.a, n.b, "error", 0, "NaN", nameof(typeof(err)), 0, 0, 0, "NaN", "NaN", "NaN", "NaN", "NaN", "NaN", "NaN", "NaN", "NaN", "NaN",
          repr(round(seconds, digits = 5))), ' ')
    extras ? line * " -1 - NaN NaN" : line
end

"The results in a file: (settings line, vector of named tuples). A last line cut off by an interruption is ignored."
function read_results(path::AbstractString)
    lines = split(read(path, String), '\n'; keepempty = true)
    complete = lines[1:end-1]                        # whatever follows the last newline is not a complete line
    settings = isempty(complete) ? "" : String(complete[1])
    rows = NamedTuple[]
    f(x) = parse(Float64, x)
    for l in complete
        (isempty(l) || startswith(l, '#')) && continue
        c = split(l)
        length(c) == 21 || length(c) == 25 || error("a result line with $(length(c)) fields in $path")
        more = length(c) == 25 ? (; syzygies = parse(Int, c[22]), label = String(c[23]), a_pair = f(c[24]), e_pair = f(c[25])) : (;)
        push!(rows, (; name = LatticeName(parse(Int, c[1]), parse(Int, c[2]), parse(Int, c[3])), outcome = Symbol(c[4]), body = parse(Int, c[5]),
                     t = f(c[6]), status = Symbol(c[7]), steps = parse(Int, c[8]), legs = parse(Int, c[9]), chart_steps = parse(Int, c[10]),
                     closest = f(c[11]), stretch = f(c[12]), stretch_small = f(c[13]), sideways = f(c[14]), largest_stretch = f(c[15]),
                     Λ = f(c[16]), ε = f(c[17]), E_star = f(c[18]), dE_star = (f(c[19]), f(c[20])), seconds = f(c[21]), more...))
    end
    settings, rows
end

"""
Run the starts `names` and append their results to the file `path`. Returns (run now, already in the file).
`numbers` is the number type; with `derivatives` the stretch limit is active. With `extras` each line also carries
the syzygy count, the bound-pair label and the elements of the pair left behind; a file is made with or without them.
"""
function run_many(names::AbstractVector{LatticeName}, path::AbstractString; masses::Tuple{Real,Real,Real} = (1, 1, 1),
                  method = Vern9Method(), numbers::Type = Float64, derivatives::Bool = true, tol::Float64 = 1e-12,
                  rule::EscapeRule = EscapeRule(), maxsteps::Int = 5_000_000, extras::Bool = false)
    settings = settings_line(method, numbers, derivatives, tol, rule, masses, maxsteps, extras)
    done = Set{LatticeName}()
    if isfile(path) && filesize(path) > 0
        text = read(path, String)
        if !endswith(text, '\n')                     # a line cut off by an interruption: remove it
            keep = something(findlast('\n', text), 0)
            open(io -> truncate(io, keep), path, "r+")
        end
        old, rows = read_results(path)
        old == settings || error("the file $path was made with other settings:\n  $old\nrequested:\n  $settings")
        for r in rows
            push!(done, r.name)
        end
    else
        mkpath(dirname(abspath(path)))
        open(path, "w") do io
            println(io, settings); println(io, "# ", RESULT_COLUMNS, extras ? EXTRA_COLUMNS : "")
        end
    end
    todo = [n for n in names if !(n in done)]
    isempty(todo) && return (0, length(names))

    function one(n::LatticeName)
        t0 = time()
        try
            y0 = start_state(n, masses, numbers; derivatives)
            r = decide(method, derivatives ? carried(y0) : y0, masses, tol; rule, maxsteps, label = extras)
            result_line(n, r, time() - t0, extras)
        catch err
            err isa InterruptException && rethrow()
            error_line(n, err, time() - t0, extras)
        end
    end
    jobs = Channel{LatticeName}(length(todo))
    foreach(n -> put!(jobs, n), todo); close(jobs)
    finished = Channel{String}(256)
    workers = [Threads.@spawn(for n in jobs
                                  put!(finished, one(n))
                              end) for _ in 1:min(Threads.nthreads(), length(todo))]
    open(path, "a") do io
        for _ in 1:length(todo)
            println(io, take!(finished)); flush(io)
        end
    end
    foreach(wait, workers)
    (length(todo), length(names) - length(todo))
end
