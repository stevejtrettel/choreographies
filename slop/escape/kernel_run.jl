# Run the kernel on the segment starts (output/stretch/line.txt), for the tests K1–K4.
#   julia slop/escape/kernel_run.jl <level> <k> <n>
# level: "f64" (Float64, 1e-13, no stretch), "d2" (Dual{2}, 1e-13, with stretch), "dd22" (Double64, 1e-22), "dd25" (Double64, 1e-25)
# starts with index ≡ k mod n → output/escape/kernel-<level>-<k>.txt, one line per start:  i  <record_line>
# (Temporary driver with fixed slices; the runner of §8 R replaces it.)
include(joinpath(@__DIR__, "..", "trust", "core.jl"))
include(joinpath(@__DIR__, "..", "stretch", "startmap.jl"))
include(joinpath(@__DIR__, "kernel.jl"))
function main()
    level = ARGS[1]; k = parse(Int, ARGS[2]); n = parse(Int, ARGS[3])
    T, tol = level == "f64" ? (Float64, 1e-13) : level == "d2" ? (Dual{2}, 1e-13) : level == "dd22" ? (Double64, 1e-22) : (Double64, 1e-25)
    system = NBody([1.0, 1.0, 1.0])
    rows = [parse.(Float64, split(l)) for l in eachline(joinpath(@__DIR__, "..", "..", "output", "stretch", "line.txt"))]
    out = joinpath(@__DIR__, "..", "..", "output", "escape", "kernel-$level-$k.txt")
    done = Set{Int}(); isfile(out) && for l in eachline(out); push!(done, parse(Int, split(l)[1])); end
    mk(u, v) = T === Dual{2} ? start_state(Dual{2}(u, (1.0, 0.0)), Dual{2}(v, (0.0, 1.0))) : start_state(T(u), T(v))
    kernel(system, T, mk(rows[1][3], rows[1][4]), tol; tmax = 5.0)      # compile
    open(out, "a") do io
        for r in rows
            i = Int(r[1]); (i % n == k && !(i in done)) || continue
            # Double-double starts from the double coordinates of the segment point (the segment is not on the lattice).
            println(io, i, " ", record_line(kernel(system, T, mk(r[3], r[4]), tol; maxsec = 600.0))); flush(io)
        end
    end
end
main()
