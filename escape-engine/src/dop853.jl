# The integrator: DOP853 (Hairer, Nørsett, Wanner), an explicit Runge–Kutta method of order 8 that
# chooses its own step lengths from an estimate of the error of each step.
#
# It integrates y′ = f(w, y) for any right-hand side `f!(dy, w, y)`, in any number type. Step lengths of the
# main sequence are Float64 in every number type, and the error estimate uses values only, so a run in a
# derivative-carrying type takes exactly the steps of the plain run.
#
# Pure pieces, each tested on its own:  rk_step!, error_norm, e8, next_step, initial_step.
# The stepper:  Stepper, step!, run_steps!, land.

export Stepper, step!, run_steps!, land, rk_step!, error_norm, e8, next_step, initial_step

"The rounding unit of a base type."
rounding_unit(::Type{T}) where {T} = Float64(eps(T))

"Whether sums of steps are accumulated with compensation (in Float64 only)."
compensated(::Type{Float64}) = true
compensated(::Type) = false

# --- one step ---------------------------------------------------------------------------------------------

"""
One step of length `h` from (w, y), given K[1] = f(w, y). Fills K[2…12], and
  increment = h Σ b_i K_i,   ynew = y + increment,   e5 = Σ er_i K_i,   e3 = Σ b_i K_i − Σ bhh_i K_i.
Eleven evaluations of f.
"""
function rk_step!(f!, tab::Tableau, w, y::Vector{NT}, h, K::Vector{Vector{NT}}, stage::Vector{NT},
                  increment::Vector{NT}, ynew::Vector{NT}, e5::Vector{NT}, e3::Vector{NT}) where {NT}
    n = length(y)
    for i in 2:12
        for k in 1:n
            acc = zero(NT)
            for (j, aij) in tab.a[i]
                acc += aij * K[j][k]
            end
            stage[k] = y[k] + h * acc
        end
        f!(K[i], w + tab.c[i] * h, stage)
    end
    for k in 1:n
        sb = zero(NT)
        for (j, bj) in tab.b
            sb += bj * K[j][k]
        end
        s5 = zero(NT)
        for (j, ej) in tab.er
            s5 += ej * K[j][k]
        end
        s3 = sb
        for (j, bj) in tab.bhh
            s3 -= bj * K[j][k]
        end
        increment[k] = h * sb
        ynew[k] = y[k] + increment[k]
        e5[k] = s5
        e3[k] = s3
    end
    nothing
end

"""
The error estimate of a step, a Float64. With sk_i = tol + tol · max(|y_i|, |ynew_i|),
err5 = Σ (e5_i/sk_i)², err3 = Σ (e3_i/sk_i)², D = err5 + err3/100:
err = 0 if D = 0, otherwise |h| · err5 / √(n D). Values only.
"""
function error_norm(y::Vector, ynew::Vector, e5::Vector, e3::Vector, h, tol::Float64)
    BT = typeof(value(y[1]))
    err5 = zero(BT); err3 = zero(BT)
    for i in eachindex(y)
        sk = tol + tol * max(abs(value(y[i])), abs(value(ynew[i])))
        q5 = value(e5[i]) / sk; q3 = value(e3[i]) / sk
        err5 += q5 * q5
        err3 += q3 * q3
    end
    D = err5 + err3 / 100
    iszero(D) && return 0.0
    Float64(abs(value(h)) * err5 / sqrt(length(y) * D))
end

"The eighth root, as three square roots."
e8(x::Float64) = sqrt(sqrt(sqrt(x)))

const SAFETY = 0.9
const GROW = 6.0                 # a step may grow by at most this factor
const SHRINK = 1 / 0.333         # and shrink by at most this one (the constant of the published code)

"""
    next_step(err, h, after_rejection) -> (accepted, next h)

Accepted if err ≤ 1; the next step is h / clamp(e8(err)/0.9, 1/6, SHRINK), and not longer than h if the
previous attempt was a rejection. Otherwise rejected, retried with h / min(SHRINK, e8(err)/0.9).
An err that is not finite is a rejection with the largest reduction.
"""
function next_step(err::Float64, h::Float64, after_rejection::Bool)
    if !(err <= 1)
        factor = isfinite(err) ? min(SHRINK, e8(err) / SAFETY) : SHRINK
        return (false, h / factor)
    end
    hn = h / clamp(e8(err) / SAFETY, 1 / GROW, SHRINK)
    (true, after_rejection ? min(hn, h) : hn)
end

"""
The first step length of a leg, from y, K1 = f(w, y) and one more evaluation of f. Values only, Float64.
"""
function initial_step(f!, w, y::Vector{NT}, K1::Vector{NT}, tol::Float64, stage::Vector{NT}, K2::Vector{NT}) where {NT}
    d0 = 0.0; d1 = 0.0
    for i in eachindex(y)
        sk = tol + tol * abs(Float64(value(y[i])))
        d0 += (Float64(value(y[i])) / sk)^2
        d1 += (Float64(value(K1[i])) / sk)^2
    end
    ha = (d0 < 1e-10 || d1 < 1e-10) ? 1e-6 : 0.01 * sqrt(d0 / d1)
    for i in eachindex(y)
        stage[i] = y[i] + ha * K1[i]
    end
    f!(K2, w + ha, stage)
    d2 = 0.0
    for i in eachindex(y)
        sk = tol + tol * abs(Float64(value(y[i])))
        d2 += ((Float64(value(K2[i])) - Float64(value(K1[i]))) / sk)^2
    end
    d2 = sqrt(d2) / ha
    dm = max(d2, sqrt(d1))
    hb = dm <= 1e-15 ? max(1e-6, 1e-3 * ha) : e8(0.01 / dm)
    min(100 * ha, hb)
end

# --- the stepper ----------------------------------------------------------------------------------------------

mutable struct Stepper{NT,BT,F}
    f!::F
    tab::Tableau{BT}
    tol::Float64
    reuse::Bool
    w::NT                              # the independent variable
    y::Vector{NT}
    carry_w::NT
    carry_y::Vector{NT}
    h::Float64                         # length of the next step
    h_leg::Float64                     # the first step length of this leg
    after_rejection::Bool
    k1_ready::Bool                     # K[1] holds f(w, y)
    K::Vector{Vector{NT}}              # stages 1…12, and 13 for the evaluation at the accepted end
    stage::Vector{NT}
    increment::Vector{NT}
    ynew::Vector{NT}
    e5::Vector{NT}
    e3::Vector{NT}
    # the last accepted step, kept for landing
    has_last::Bool
    last_w::NT
    last_y::Vector{NT}
    last_K1::Vector{NT}
    last_h::Float64
    landing_K::Vector{Vector{NT}}
    # counters
    accepted::Int
    rejected::Int
    evaluations::Int
    landing_evaluations::Int
end

"""
    Stepper(f!, w, y, tol; reuse = true)

An integrator of y′ = f(w, y) from (w, y). Makes two evaluations of f: the first stage and the probe of
the first step length.
"""
function Stepper(f!::F, w::NT, y::Vector{NT}, tol::Float64; reuse::Bool = true) where {F,NT}
    BT = basetype(NT); n = length(y); z() = zeros(NT, n)
    s = Stepper{NT,BT,F}(f!, tableau(BT), tol, reuse, w, copy(y), zero(NT), z(), 0.0, 0.0, false, true,
        [z() for _ in 1:13], z(), z(), z(), z(), z(), false, w, z(), z(), 0.0, [z() for _ in 1:13], 0, 0, 0, 0)
    f!(s.K[1], s.w, s.y)
    s.h = initial_step(f!, s.w, s.y, s.K[1], tol, s.stage, s.K[2])
    s.h_leg = s.h
    s.evaluations = 2
    s
end

"Accept the step of length h just computed in ynew / increment."
function commit!(s::Stepper{NT,BT}, h::Float64) where {NT,BT}
    s.has_last = true; s.last_w = s.w; s.last_h = h
    copyto!(s.last_y, s.y); copyto!(s.last_K1, s.K[1])
    if compensated(BT)
        for k in eachindex(s.y)
            d = s.increment[k] - s.carry_y[k]
            t = s.y[k] + d
            s.carry_y[k] = (t - s.y[k]) - d
            s.y[k] = t
        end
        d = h - s.carry_w
        t = s.w + d
        s.carry_w = (t - s.w) - d
        s.w = t
    else
        copyto!(s.y, s.ynew)
        s.w = s.w + h
    end
    s.accepted += 1
    if s.reuse
        f!_at_end!(s)
    else
        s.k1_ready = false
    end
    nothing
end

"Evaluate f at the current point into K[1] (through K[13], then exchanged)."
function f!_at_end!(s::Stepper)
    s.f!(s.K[13], s.w, s.y)
    s.K[1], s.K[13] = s.K[13], s.K[1]
    s.evaluations += 1
    s.k1_ready = true
    nothing
end

"""
    step!(stepper) -> :ok | :step_too_small | :rejections

One accepted step. Fails with `:step_too_small` if the step length is at most 10 rounding units of
max(|w|, the first step of the leg), and with `:rejections` at the 50th consecutive rejection.
"""
function step!(s::Stepper{NT,BT}) where {NT,BT}
    s.k1_ready || f!_at_end!(s)
    rejections = 0
    while true
        h = s.h
        h <= 10 * rounding_unit(BT) * max(abs(Float64(value(s.w))), s.h_leg) && return :step_too_small
        rk_step!(s.f!, s.tab, s.w, s.y, h, s.K, s.stage, s.increment, s.ynew, s.e5, s.e3)
        s.evaluations += 11
        err = error_norm(s.y, s.ynew, s.e5, s.e3, h, s.tol)
        accepted, hn = next_step(err, h, s.after_rejection)
        s.h = hn
        if accepted
            s.after_rejection = false
            commit!(s, h)
            return :ok
        end
        s.after_rejection = true
        s.rejected += 1
        rejections += 1
        rejections >= 50 && return :rejections
    end
end

"Take exactly the steps of the given lengths, with no error control (for tests)."
function run_steps!(s::Stepper, lengths)
    for h in lengths
        s.k1_ready || f!_at_end!(s)
        rk_step!(s.f!, s.tab, s.w, s.y, h, s.K, s.stage, s.increment, s.ynew, s.e5, s.e3)
        s.evaluations += 11
        commit!(s, Float64(h))
    end
    nothing
end

"""
    land(stepper, t) -> (:ok, w, y) | (:outside, …) | (:landing_error, …)

The state at the value `t` of the independent variable inside the last accepted step, computed by taking
one step of the right length from that step's start. Nothing in the stepper's main sequence changes.
The length is a value of the base type and carries no derivatives.
"""
function land(s::Stepper{NT,BT}, t) where {NT,BT}
    t = BT(t)
    (s.has_last && value(s.last_w) <= t <= value(s.w)) || return (:outside, s.w, s.y)
    t == value(s.last_w) && return (:ok, s.last_w, copy(s.last_y))
    t == value(s.w) && return (:ok, s.w, copy(s.y))
    len = t - value(s.last_w)
    n = length(s.y); z() = zeros(NT, n)
    copyto!(s.landing_K[1], s.last_K1)
    stage = z(); increment = z(); ynew = z(); e5 = z(); e3 = z()
    rk_step!(s.f!, s.tab, s.last_w, s.last_y, len, s.landing_K, stage, increment, ynew, e5, e3)
    s.landing_evaluations += 11
    err = error_norm(s.last_y, ynew, e5, e3, len, s.tol)
    (err <= 1 ? :ok : :landing_error, s.last_w + len, ynew)
end
