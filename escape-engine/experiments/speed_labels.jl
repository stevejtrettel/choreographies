# What does watching the syzygies cost? The level-6 wedge starts (2,110), one thread, labels off and on in turn,
# three rounds; the time of each round and the ratio. (Run on a quiet core; the ratio is what matters.)
#   julia -t 1 --project=escape-engine escape-engine/experiments/speed_labels.jl
using EscapeEngine, Printf
import EscapeEngine: carried
M = (1, 1, 1); names = [reduce_name(6, a, b) for a in 1:63 for b in -63:-1 if in_wedge(reduce_name(6, a, b))]
starts = [carried(start_state(n, M, Float64; derivatives = true)) for n in names]
go(label) = (t = time(); s = 0; for y in starts; s += decide(Vern9Method(), copy(y), M, 1e-12; label).steps; end; (time() - t, s))
go(false); go(true)                                  # compile
off = Float64[]; on = Float64[]; steps = (0, 0)
for round in 1:3
    a = go(false); b = go(true); push!(off, a[1]); push!(on, b[1]); global steps = (a[2], b[2])
    @printf("round %d: labels off %.2f s, on %.2f s, ratio %.3f\n", round, a[1], b[1], b[1] / a[1])
end
@printf("steps: off %d, on %d (the same run); best of three: off %.2f s, on %.2f s, ratio %.3f\n", steps[1], steps[2], minimum(off), minimum(on), minimum(on) / minimum(off))
