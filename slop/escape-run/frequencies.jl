# Frequencies of bound orbits on the brake section, as the TypeScript island render measures them
# (src/sections/brake-342.ts sectionRun + slop/prototypes/section/frequency.ts analyze), so the two can be compared
# and an island can be coloured by its torus frequencies (Steve, 2026-12-06). Also the Newton seeds of each orbit.
#
#   MASSES=2,3,4 julia -t 8 --project=compute/studies/escape slop/escape-run/frequencies.jl names <list> <crossings> <out>
#       <list>: a file under runs/ with lines "L a b" (lattice starts); <out> under runs/. Resumes from <out>.
#   MASSES=2,3,4 julia -t 8 --project=compute/studies/escape slop/escape-run/frequencies.jl friend <list> <crossings> <out>
#       <list>: lines "id x y" in the render's brake coordinates (A = mass 3 at -1/2, B = mass 4 at +1/2, C = mass 2
#       at (x, y)); mapped to our disc (Jacobi vectors, I = 1, Z1 real, s3 = |.|, Lambert). Only for MASSES=2,3,4.
#
# Section: the maxima of the moment of inertia I (dI/dt from + to -), as the render. Between two steps of the run
# the positions are the quintic Hermite interpolant of (q, v, a) at the step ends; the crossing is found by bisection
# on dI/dt of the interpolant. The start (at rest) is the first section point, as in the render. A run stops after
# <crossings> crossings, or when the largest side passes 20 times the start's (the render's escape test), or at
# tmax = 12 <crossings> (our time; one crossing is ~9.8).
# Section point (x', y', x'', y''): z = -1/2 + (q_C - q_A)/(q_B - q_A) and dz/dt, our bodies 1 = C, 2 = A, 3 = B.
# Frequencies (turns per crossing) are dimensionless; the render's other units differ from ours (time x 5.511),
# which changes only dz/dt, and each signal's rate part is scaled by its own spread, so nu is comparable directly.
#
# Columns: L a b (or id u v) crossings t status nuIn nuTr ampIn ampTr diffusion minSpeed minSpeedAt
#          seed1_t seed1_K seed2_t seed2_K seed3_t seed3_K seconds
#   seeds: the three deepest local minima of the kinetic energy K at step ends (brake_newton.jl's seeds).
#   nu... are "NaN" with fewer than 200 section points (the render's rule).
using ThreeBody, Escape, Printf, Base.Threads
include("masses.jl")
const X0 = 0.07700356293284          # the periodic brake orbit's start x (brake-342.ts)
const TOL = 1e-12

# ---------------- the frequency analysis, ported line by line from frequency.ts ----------------
function fft!(re::Vector{Float64}, im::Vector{Float64})
    n = length(re); j = 0
    for i in 1:n-1
        bit = n >> 1
        while j & bit != 0; j ⊻= bit; bit >>= 1; end
        j ⊻= bit
        if i < j
            re[i+1], re[j+1] = re[j+1], re[i+1]; im[i+1], im[j+1] = im[j+1], im[i+1]
        end
    end
    len = 2
    while len <= n
        ang = -2π / len; wr = cos(ang); wi = sin(ang)
        for i in 0:len:n-1
            cr = 1.0; ci = 0.0
            for k in 0:len÷2-1
                a = i + k + len ÷ 2 + 1; b = i + k + 1
                ar = re[a] * cr - im[a] * ci; ai = re[a] * ci + im[a] * cr
                re[a] = re[b] - ar; im[a] = im[b] - ai
                re[b] = re[b] + ar; im[b] = im[b] + ai
                t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t
            end
        end
        len <<= 1
    end
end

"The main frequency (turns per step, in (-1/2, 1/2]) of a + i b: Hann window, zero-padded FFT peak, golden section."
function main_frequency(a::Vector{Float64}, b::Vector{Float64})
    n = length(a)
    w = [0.5 * (1 - cos(2π * (k + 0.5) / n)) for k in 0:n-1]
    m = 1
    while m < 4n; m <<= 1; end
    re = zeros(m); im = zeros(m)
    for k in 1:n; re[k] = w[k] * a[k]; im[k] = w[k] * b[k]; end
    fft!(re, im)
    best = 0; bestP = -1.0
    for j in 0:m-1
        p = re[j+1]^2 + im[j+1]^2
        if p > bestP; bestP = p; best = j; end
    end
    function power(nu)
        sr = 0.0; si = 0.0
        for k in 0:n-1
            c = cos(2π * nu * k); s = sin(2π * nu * k)
            sr += w[k+1] * (a[k+1] * c + b[k+1] * s); si += w[k+1] * (b[k+1] * c - a[k+1] * s)
        end
        sr^2 + si^2
    end
    lo = (best - 1) / m; hi = (best + 1) / m; g = (sqrt(5) - 1) / 2
    x1 = hi - g * (hi - lo); x2 = lo + g * (hi - lo); f1 = power(x1); f2 = power(x2)
    for _ in 1:40
        if f1 > f2
            hi = x2; x2 = x1; f2 = f1; x1 = hi - g * (hi - lo); f1 = power(x1)
        else
            lo = x1; x1 = x2; f1 = f2; x2 = lo + g * (hi - lo); f2 = power(x2)
        end
    end
    nu = (lo + hi) / 2
    nu - round(nu)
end

function signals(P, from, to)       # 1-based, P[from:to-1]
    n = to - from
    ai = [P[from+k][1] - X0 for k in 0:n-1]; bi = [P[from+k][3] for k in 0:n-1]
    at = [P[from+k][2] for k in 0:n-1];      bt = [P[from+k][4] for k in 0:n-1]
    rms(v) = (r = sqrt(sum(abs2, v) / length(v)); r == 0 ? 1.0 : r)
    si = rms(ai) / rms(bi); st = rms(at) / rms(bt)
    (ai, bi .* si, at, bt .* st)
end

function analyze(P)
    n = length(P); minSpeed = Inf; minSpeedAt = -1; ampIn = 0.0; ampTr = 0.0
    for k in 1:n
        p = P[k]
        ampIn = max(ampIn, abs(p[1] - X0)); ampTr = max(ampTr, abs(p[2]))
        if k > 1
            s = hypot(p[3], p[4]); s < minSpeed && (minSpeed = s; minSpeedAt = k - 1)
        end
    end
    n < 200 && return (NaN, NaN, ampIn, ampTr, NaN, n > 1 ? minSpeed : NaN, n > 1 ? minSpeedAt : -1)
    h = n >> 1
    all = signals(P, 1, n + 1); A = signals(P, 1, h + 1); B = signals(P, h + 1, 2h + 1)
    nuIn = main_frequency(all[1], all[2]); nuTr = main_frequency(all[3], all[4])
    dIn = abs(main_frequency(A[1], A[2]) - main_frequency(B[1], B[2]))
    dTr = abs(main_frequency(A[3], A[4]) - main_frequency(B[3], B[4]))
    (abs(nuIn), abs(nuTr), ampIn, ampTr, log10(max(dIn, dTr, 1e-16)), minSpeed, minSpeedAt)
end

# ---------------- the section ----------------
"(x', y', x'', y'') of a Cartesian state: z = -1/2 + (q_C - q_A)/(q_B - q_A), C = body 1, A = body 2, B = body 3."
function shape_point(q, v)
    qa = complex(q[3], q[4]); qb = complex(q[5], q[6]); qc = complex(q[1], q[2])
    va = complex(v[3], v[4]); vb = complex(v[5], v[6]); vc = complex(v[1], v[2])
    u = qb - qa; w = qc - qa; du = vb - va; dw = vc - va
    z = w / u; dz = (dw * u - w * du) / u^2
    (-0.5 + real(z), imag(z), real(dz), imag(dz))
end

idot(q, v, m) = 2 * (m[1] * (q[1] * v[1] + q[2] * v[2]) + m[2] * (q[3] * v[3] + q[4] * v[4]) + m[3] * (q[5] * v[5] + q[6] * v[6]))
kin(v, m) = (m[1] * (v[1]^2 + v[2]^2) + m[2] * (v[3]^2 + v[4]^2) + m[3] * (v[5]^2 + v[6]^2)) / 2

mutable struct Section
    m::NTuple{3,Float64}; eq::PlainEquations{NTuple{3,Float64}}; count::Int; size0::Float64
    t0::Float64; q0::Vector{Float64}; v0::Vector{Float64}; a0::Vector{Float64}; I0::Float64; K0::Float64; Kdown::Bool
    points::Vector{NTuple{4,Float64}}; seeds::Vector{Tuple{Float64,Float64}}; escaped::Bool
    dy::Vector{Float64}; yv::Vector{Float64}
end

function hermite(s, h, q0, v0, a0, q1, v1, a1)
    s2 = s * s; s3 = s2 * s; s4 = s3 * s; s5 = s4 * s
    H0 = 1 - 10s3 + 15s4 - 6s5; H1 = s - 6s3 + 8s4 - 3s5; H2 = (s2 - 3s3 + 3s4 - s5) / 2
    H5 = 10s3 - 15s4 + 6s5;     H4 = -4s3 + 7s4 - 3s5;     H3 = (s3 - 2s4 + s5) / 2
    D0 = -30s2 + 60s3 - 30s4;   D1 = 1 - 18s2 + 32s3 - 15s4; D2 = (2s - 9s2 + 12s3 - 5s4) / 2
    D5 = 30s2 - 60s3 + 30s4;    D4 = -12s2 + 28s3 - 15s4;    D3 = (3s2 - 8s3 + 5s4) / 2
    q = [H0 * q0[k] + h * H1 * v0[k] + h^2 * H2 * a0[k] + H5 * q1[k] + h * H4 * v1[k] + h^2 * H3 * a1[k] for k in 1:6]
    v = [(D0 * q0[k] + h * D1 * v0[k] + h^2 * D2 * a0[k] + D5 * q1[k] + h * D4 * v1[k] + h^2 * D3 * a1[k]) / h for k in 1:6]
    q, v
end

function (S::Section)(t, y)
    for k in 1:12; S.yv[k] = value(y[k]); end
    q1 = S.yv[1:6]; v1 = S.yv[7:12]
    S.eq(S.dy, S.yv); a1 = S.dy[7:12]
    I1 = idot(q1, v1, S.m); K1 = kin(v1, S.m)
    if S.I0 > 0 && I1 <= 0                       # a maximum of I between the last step end and this one
        h = t - S.t0; lo = 0.0; hi = 1.0
        for _ in 1:60
            mid = (lo + hi) / 2; q, v = hermite(mid, h, S.q0, S.v0, S.a0, q1, v1, a1)
            idot(q, v, S.m) > 0 ? (lo = mid) : (hi = mid)
        end
        q, v = hermite((lo + hi) / 2, h, S.q0, S.v0, S.a0, q1, v1, a1)
        push!(S.points, shape_point(q, v))
    end
    # kinetic minima at step ends (seeds): K went down to the previous end and comes up now
    if S.Kdown && K1 > S.K0
        push!(S.seeds, (S.t0, S.K0)); sort!(S.seeds, by = last); length(S.seeds) > 3 && pop!(S.seeds)
    end
    S.Kdown = K1 < S.K0
    S.t0 = t; S.q0 = q1; S.v0 = v1; S.a0 = a1; S.I0 = I1; S.K0 = K1
    d12 = hypot(q1[3] - q1[1], q1[4] - q1[2]); d13 = hypot(q1[5] - q1[1], q1[6] - q1[2]); d23 = hypot(q1[5] - q1[3], q1[6] - q1[4])
    if max(d12, d13, d23) > 20 * S.size0; S.escaped = true; return true; end
    length(S.points) > S.count                    # count + 1 points: the start and `count` crossings
end

function measure(name, count)
    m = Float64.(MASSES); eq = PlainEquations(m)
    y0 = start_state(name, MASSES, Float64)
    q0 = y0[1:6]; v0 = y0[7:12]; dy = zeros(12); eq(dy, y0)
    size0 = max(hypot(q0[3] - q0[1], q0[4] - q0[2]), hypot(q0[5] - q0[1], q0[6] - q0[2]), hypot(q0[5] - q0[3], q0[6] - q0[4]))
    S = Section(m, eq, count, size0, 0.0, q0, v0, dy[7:12], idot(q0, v0, m), 0.0, false,
                [shape_point(q0, v0)], Tuple{Float64,Float64}[], false, zeros(12), zeros(12))
    t1 = time()
    r = run_to(Vern9Method(), y0, eq, 12.0 * count, TOL; regularization = SwitchingLeviCivita(), observe = S)
    status = S.escaped ? "escape" : r.status === :stopped ? "returns" : r.status === :ok ? "time" : string(r.status)
    a = analyze(S.points)
    seeds = [S.seeds; fill((NaN, NaN), 3 - length(S.seeds))]
    (length(S.points) - 1, Float64(r.t), status, a, seeds, time() - t1)
end

fmt(x::Float64) = isnan(x) ? "NaN" : @sprintf("%.12g", x)
line(key, res) = join([key; string(res[1]); fmt(res[2]); res[3]; fmt.(collect(res[4][1:6])); string(res[4][7]);
                       [fmt(x) for s in res[5] for x in s]; @sprintf("%.3f", res[6])], " ")

"Disc point (u, v) of the render's start (x, y): A (mass 3) at -1/2, B (mass 4) at +1/2, C (mass 2) at (x, y)."
function friend_to_disc(x, y)
    MASSES == (2 / 3, 1.0, 4 / 3) || error("the render's starts are for MASSES=2,3,4")
    m1, m2, m3 = 2.0, 3.0, 4.0                    # our bodies: 1 = C, 2 = A, 3 = B
    q1 = complex(x, y); q2 = complex(-0.5, 0.0); q3 = complex(0.5, 0.0)
    mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
    Z1 = sqrt(mu1) * (q1 - q2); Z2 = sqrt(mu2) * (q3 - (m1 * q1 + m2 * q2) / (m1 + m2))
    I = abs2(Z1) + abs2(Z2); Z1 /= sqrt(I); Z2 /= sqrt(I)
    z1 = abs(Z1); z2 = Z2 * conj(Z1) / z1
    s1 = abs2(Z1) - abs2(Z2); s2 = 2 * z1 * real(z2); s3 = abs(2 * z1 * imag(z2))
    phi = sqrt((1 + s3) / 2)
    s1 / phi, s2 / phi
end

function main()
    mode, list, count, out = ARGS[1], ARGS[2], parse(Int, ARGS[3]), ARGS[4]
    runs = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
    path = joinpath(runs, out); mkpath(dirname(path))
    jobs = Tuple{String,Any}[]
    for l in eachline(joinpath(runs, list))
        (startswith(l, '#') || isempty(strip(l))) && continue
        c = split(l)
        if mode == "friend"
            u, v = friend_to_disc(parse(Float64, c[2]), parse(Float64, c[3]))
            push!(jobs, (@sprintf("%s %.15f %.15f", c[1], u, v), ExplicitName(u, v)))
        else
            n = reduce_name(parse.(Int, c[1:3])...); push!(jobs, (join([n.L, n.a, n.b], " "), n))
        end
    end
    run_jobs(jobs, path, count, mode)
end

"Run the jobs [(key, name)] to `count` crossings into the file `path` (resumes: keys already in it are skipped)."
function run_jobs(jobs, path, count, mode = "names")
    settings = "# frequencies.jl: section I maxima, crossings=$count tol=$TOL masses=$MASSES mode=$mode"
    done = Set{String}()
    if isfile(path)
        lines = readlines(path); (isempty(lines) || lines[1] == settings) || error("$path was made with other settings")
        for l in lines; startswith(l, '#') || push!(done, join(split(l)[1:3], " ")); end
    else
        open(path, "w") do io
            println(io, settings)
            println(io, "# ", mode == "friend" ? "id u v" : "L a b", " crossings t status nuIn nuTr ampIn ampTr diffusion minSpeed minSpeedAt seed1_t seed1_K seed2_t seed2_K seed3_t seed3_K seconds")
        end
    end
    todo = [j for j in jobs if !(j[1] in done)]
    println(length(jobs), " starts, ", length(jobs) - length(todo), " already in the file, ", length(todo), " to run"); flush(stdout)
    lk = ReentrantLock(); t0 = time(); io = open(path, "a")
    @threads :dynamic for j in todo
        res = try measure(j[2], count) catch err; (0, NaN, "error", (NaN, NaN, NaN, NaN, NaN, NaN, -1), fill((NaN, NaN), 3), 0.0) end
        s = line(j[1], res)
        lock(lk) do; println(io, s); flush(io); end
    end
    close(io)
    println("ran ", length(todo), " in ", round(time() - t0, digits = 1), " s"); flush(stdout)
    length(todo), time() - t0
end

if abspath(PROGRAM_FILE) == (@__FILE__)
    if ARGS[1] == "map"
        u, v = friend_to_disc(parse(Float64, ARGS[2]), parse(Float64, ARGS[3])); @printf("%.12f %.12f\n", u, v)
    else
        main()
    end
end
