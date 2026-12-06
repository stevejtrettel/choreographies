# The run loop: one start, from time 0 to a given time, through whatever charts the regularization asks for.
# No integrator and no particular regularization in this file.
#
# The run loop knows no particular system. It is given the plain equations `plain` (an autonomous
# right-hand side `plain(dy, y)`, in the plain chart, with time as the independent variable) and a
# regularization (regularization.jl), which provides the other charts and their equations from `plain`.
#
# A method (an integrator) is anything for which these five functions are defined, where f!(dy, y) is an
# autonomous right-hand side (the plain equations or a chart's equations, which a method may recognise and
# replace by its own form of the same equations) and the independent variable of a leg starts at 0:
#
#   leg = open_leg(method, f!, y0, tol)     start integrating from y0
#   advance!(leg) -> Bool                   take one accepted step; false if the method gave up
#   elapsed(leg)                            the independent variable reached (a plain number)
#   current(leg)                            the state reached (read only; valid until the next advance!)
#   flow(method, f!, y0, Δ, tol)            the state after exactly Δ of the independent variable, or
#                                           nothing if the method could not get there
#
# Optional: reopen!(leg, method, f!, y0, tol) starts a new leg reusing an old leg's storage. It must return
# a leg of the same kind and behave exactly as open_leg would; by default it simply calls open_leg.
#
# What a regularization provides is listed in regularization.jl.
#
# Watching a run: `observe(t, y) -> Bool`, if given, is called after every completed step that does not end
# the run, with the time and the Cartesian state reached (derivative parts at fixed time; valid only during
# the call). Returning true stops the run there, with status :stopped.
#
# Speed: the stepping of a leg happens in `plain_leg!` and `chart_leg!`, which are compiled for the exact
# kind of leg they are given, and which create no arrays.

export run_to, open_leg, reopen!, advance!, elapsed, current, flow

function open_leg end
function advance! end
function elapsed end
function current end
function flow end
reopen!(leg, method, f!, y0, tol) = open_leg(method, f!, y0, tol)

"What a run carries from leg to leg."
mutable struct RunState{NT,B}
    y::Vector{NT}             # the Cartesian state at time t
    t::B
    steps::Int
    legs::Int
    chart_steps::Int
    previous::Vector{NT}      # the state one step back, in the current leg's variables
    scratch::Vector{NT}       # a Cartesian state, for the chart rule inside a chart
    values::Vector{B}         # work arrays for the fixed-time correction
    rate::Vector{B}
end

"""
Integrate the start y0 of the plain equations `plain` from time 0 forward to the time `tend` ≥ 0 (an
ArgumentError otherwise), through the charts the
`regularization` asks for (`NoRegularization()` for none; a regularization may require more of y0, e.g.
`SwitchingLeviCivita` a centre of mass at rest at the origin, and throws an ArgumentError if it is not).
Returns (status, y, t, steps, legs, chart_steps); status is :ok, :stopped (by `observe`), :method_failed,
:landing_failed or :too_many_steps;
y is the state in the plain chart at time t, with any derivative parts taken at fixed time: at the end
time, where the observer stopped, or, if the run failed or hit its step limit, at the last accepted step.
`fixed_time = false` leaves out the fixed-time correction of the derivative parts; it exists so that a
test can show the correction matters.
"""
function run_to(method, y0::Vector{NT}, plain, tend::Real, tol::Float64; regularization, observe = nothing,
                fixed_time::Bool = true, maxsteps::Int = 5_000_000) where {NT}
    B = basetype(NT); tend = B(tend)
    tend >= 0 || throw(ArgumentError("a run goes forward from time 0; the end time is $tend"))
    reg = regularization
    check_start(reg, y0, plain)
    st = RunState{NT,B}(copy(y0), zero(B), 0, 0, 0, copy(y0), copy(y0), zeros(B, length(y0)), zeros(B, length(y0)))
    chart = select(reg, st.y, plain_chart(reg), plain)
    plain_leg = nothing; chart_leg = nothing
    while true
        st.legs += 1
        if chart == plain_chart(reg)
            plain_leg = opened(plain_leg, method, plain, st.y, tol)
            status, chart = plain_leg === nothing ? (:method_failed, chart) :
                plain_leg!(st, plain_leg, method, plain, reg, chart, tend, tol, maxsteps, observe)
        else
            eq, w0 = chart_equations(reg, chart, st.y, st.t, plain)
            chart_leg = opened(chart_leg, method, eq, w0, tol)
            status, chart = chart_leg === nothing ? (:method_failed, chart) :
                chart_leg!(st, chart_leg, method, eq, w0, reg, chart, plain, tend, tol, fixed_time, maxsteps, observe)
        end
        status === :continue ||
            return (; status, y = st.y, t = st.t, steps = st.steps, legs = st.legs, chart_steps = st.chart_steps)
    end
end

"""
Open a leg from y0, reusing the storage of the leg `old` if there is one; nothing if the method gave up
while opening it. As in a step (integrators/common.jl), a package that gives up may throw an
ErrorException (the Taylor package, choosing its first step from a start at a collision: 2026-12-03), and
the run then ends :method_failed, at the start of the leg.
"""
function opened(old, method, f!, y0, tol)
    try
        old === nothing ? open_leg(method, f!, y0, tol) : reopen!(old, method, f!, y0, tol)
    catch ex
        ex isa ErrorException || rethrow()
        nothing
    end
end

"One leg in the plain chart. Returns (status, chart): :continue with the next chart, or a final status."
function plain_leg!(st::RunState{NT,B}, leg, method, eq, reg, chart, tend::B, tol, maxsteps, observe::O) where {NT,B,O}
    resize!(st.previous, length(st.y)); copyto!(st.previous, st.y)
    t0 = st.t; tprev = st.t
    while true
        advance!(leg) || (copyto!(st.y, st.previous); st.t = tprev; return (:method_failed, chart))
        st.steps += 1
        tnow = t0 + elapsed(leg)
        if tnow >= tend
            y = flow(method, eq, st.previous, tend - tprev, tol)
            y === nothing && (copyto!(st.y, st.previous); st.t = tprev; return (:landing_failed, chart))
            st.y = y; st.t = tend
            return (:ok, chart)
        end
        cur = current(leg)
        if observe !== nothing && observe(tnow, cur)
            copyto!(st.y, cur); st.t = tnow
            return (:stopped, chart)
        end
        next = select(reg, cur, chart, eq)
        if next != chart
            copyto!(st.y, cur); st.t = tnow
            return (:continue, next)
        end
        copyto!(st.previous, cur); tprev = tnow
        if st.steps >= maxsteps
            copyto!(st.y, cur); st.t = tnow
            return (:too_many_steps, chart)
        end
    end
end

"One leg in a chart that carries its own clock. Returns (status, chart) as plain_leg! does."
function chart_leg!(st::RunState{NT,B}, leg, method, eq, w0, reg, chart, plain, tend::B, tol, fixed_time, maxsteps, observe::O) where {NT,B,O}
    resize!(st.previous, length(w0)); copyto!(st.previous, w0)
    τprev = zero(B)
    # on failure: the last accepted state, in the plain chart
    function last_accepted!()
        cartesian!(st.y, eq, st.previous)
        fixed_time && fix_time!(st.y, clock(eq, st.previous), plain, st.values, st.rate)
        st.t = value(clock(eq, st.previous))
    end
    while true
        advance!(leg) || (last_accepted!(); return (:method_failed, chart))
        st.steps += 1; st.chart_steps += 1
        cur = current(leg); τ = elapsed(leg)
        tnow = value(clock(eq, cur))
        if tnow >= tend
            w = land_in_chart(method, eq, st.previous, τ - τprev, tnow, tend, tol)
            w === nothing && (last_accepted!(); return (:landing_failed, chart))
            cartesian!(st.y, eq, w)
            fixed_time && fix_time!(st.y, clock(eq, w), plain, st.values, st.rate)
            st.t = tend
            return (:ok, chart)
        end
        cartesian!(st.scratch, eq, cur)
        corrected = false
        if observe !== nothing
            fixed_time && fix_time!(st.scratch, clock(eq, cur), plain, st.values, st.rate)
            corrected = true
            if observe(tnow, st.scratch)
                copyto!(st.y, st.scratch); st.t = tnow
                return (:stopped, chart)
            end
        end
        next = select(reg, st.scratch, chart, plain)
        if next != chart
            fixed_time && !corrected && fix_time!(st.scratch, clock(eq, cur), plain, st.values, st.rate)
            copyto!(st.y, st.scratch); st.t = tnow
            return (:continue, next)
        end
        copyto!(st.previous, cur); τprev = τ
        if st.steps >= maxsteps
            fixed_time && !corrected && fix_time!(st.scratch, clock(eq, cur), plain, st.values, st.rate)
            copyto!(st.y, st.scratch); st.t = tnow
            return (:too_many_steps, chart)
        end
    end
end

"""
From the chart state `prev`, whose clock is before `tend`, find the chart state whose clock is `tend`.
One step of length `Δstep` from prev reached the clock `tstep` ≥ tend. The clock rises along the step
(its rate is ≥ 0), so the length sought lies in [0, Δstep]: Newton's method on the length, kept inside
that bracket, which each trial narrows; a Newton step that would leave it halves it instead. Plain
Newton is not enough: near a collision the rate goes to 0 and the clock flattens to a triple root, where
Newton crawls (the miss shrinking by about 0.3 a step) or jumps far past the step (2026-12-03,
test/fast/collision.jl). Stops when the clock is within 16 ε of `tend`, or the bracket has shrunk to
rounding. Returns nothing if neither happens within 200 trials.
"""
function land_in_chart(method, eq, prev::Vector{NT}, Δstep, tstep, tend, tol) where {NT}
    B = basetype(NT); tprev = value(clock(eq, prev))
    lo = zero(B); hi = B(Δstep)                       # clock(lo) < tend ≤ clock(hi)
    Δ = hi * (tend - tprev) / (tstep - tprev)
    for _ in 1:200
        w = flow(method, eq, prev, Δ, tol)
        w === nothing && return nothing
        miss = value(clock(eq, w)) - tend
        abs(miss) <= 16 * eps(B) * max(one(B), abs(tend)) && return w
        miss < 0 ? (lo = Δ) : (hi = Δ)
        hi - lo <= 4 * eps(B) * hi && return w
        next = Δ - miss / clock_rate(eq, w)
        Δ = lo < next < hi ? next : (lo + hi) / 2
    end
    nothing
end
