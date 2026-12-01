# Derivatives at fixed time.
#
# In a Levi-Civita chart the integration runs to a fixed τ, and the clock t is part of the state, so the
# clock has derivative parts ∇t: neighbouring starts reach that τ at different times. The derivative of
# the state at fixed *time* is   ∇y − ẏ ∇t.   After this correction the clock's derivative parts are zero.

export fix_time!

"""
Replace the derivative parts of the Cartesian state y (reached at clock `clock`) by those at fixed time.
`values` and `rate` are work arrays of the base type, as long as y.
"""
function fix_time!(y::Vector{NT}, clock::NT, m, values::Vector, rate::Vector) where {NT}
    NT === basetype(NT) && return y
    for n in eachindex(y)
        values[n] = value(y[n])
    end
    cartesian_rhs!(rate, values, m)
    δ = clock - value(clock)                 # zero value, the derivative parts of the clock
    for n in eachindex(y)
        y[n] -= rate[n] * δ
    end
    y
end
fix_time!(y::Vector{NT}, clock::NT, m) where {NT} = fix_time!(y, clock, m, zeros(basetype(NT), length(y)), zeros(basetype(NT), length(y)))
