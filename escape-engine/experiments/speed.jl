# Speed gate: time, allocation and a fingerprint of the result for the chosen integrators on real starts.
# Run before and after any change to the loop or the adapters; results must be bit-identical and the times
# within the noise seen between two runs of the same code.
#
#   julia --project=escape-engine escape-engine/experiments/speed.jl <label>
#   → output/escape-engine/experiments/speed-<label>.txt
#
# Cases: three pilot starts (end times 11, 151, 1000). Vern9 in double at 1e-12 without and with the two
# derivatives; Taylor order 28 in double-double at 1e-22 (the two shorter starts only).
# Time: the smallest of 20 runs (double) or 3 runs (double-double), after a warm-up. One thread.

include(joinpath(@__DIR__, "adapters.jl"))
using Printf

const OUT = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")
const MASSES = (1, 1, 1)
const STARTS = ((1235, 0.601805655963512, -0.5981122556630305, 10.95), (899, 0.5184549847893343, -0.4495600438460656, 151.15),
                (958, 0.5330909657395619, -0.47564510484963984, 1000.0))

function start(u, v, ::Type{T}, carry) where {T}
    y0 = start_state(ExplicitName(u, v), MASSES, T; derivatives = carry)
    carry ? [ForwardDiff.Dual{Nothing}(value(x), derivs(x)...) for x in y0] : y0
end
fingerprint(y) = string(hash([x isa ForwardDiff.Dual ? (ForwardDiff.value(x), Tuple(ForwardDiff.partials(x))...) : (x,) for x in y]); base = 16)

function measure(method, y0, tend, tol, repeats)
    run_to(method, y0, MASSES, tend, tol)
    best = Inf; r = nothing
    for _ in 1:repeats
        t0 = time_ns(); r = run_to(method, y0, MASSES, tend, tol); best = min(best, (time_ns() - t0) / 1e9)
    end
    bytes = @allocated run_to(method, y0, MASSES, tend, tol)
    best, bytes, r
end

function main()
    label = isempty(ARGS) ? "run" : ARGS[1]
    mkpath(OUT)
    io = open(joinpath(OUT, "speed-$label.txt"), "w")
    say(args...) = (println(args...); println(io, args...); flush(io))
    say("start  end time  case                         steps  legs   milliseconds   microseconds/step   kilobytes   bytes/step   fingerprint")
    for (i, u, v, tend) in STARTS
        cases = Any[("Vern9 double", Lib(Vern9(), "Vern9"), Float64, false, 1e-12, 20),
                    ("Vern9 double + derivatives", Lib(Vern9(), "Vern9"), Float64, true, 1e-12, 20)]
        tend <= 200 && push!(cases, ("Taylor 28 double-double", TaylorLib(28, true), Double64, false, 1e-22, 3))
        for (name, method, T, carry, tol, repeats) in cases
            sec, bytes, r = measure(method, start(u, v, T, carry), tend, tol, repeats)
            say(@sprintf("%5d %9.2f  %-27s %6d %5d %14.4f %19.3f %11.1f %12.1f   %s", i, tend, name, r.steps, r.legs, 1000sec, 1e6sec / r.steps,
                bytes / 1024, bytes / r.steps, fingerprint(r.y)))
        end
    end
    close(io)
end
main()
