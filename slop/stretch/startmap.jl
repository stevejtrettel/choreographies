# The start map in Julia, any number type: a point (u, v) of the Lambert equal-area disk (radius √2, centred on
# the equilateral shape) → the three-body state at rest with that shape and energy −1, centre of mass at 0.
# A port of the JS chain lambertToShape → ThreeBodyShape.configuration(s, 1) → brakeState → toCenterOfMassFrame
# (slop/escape-sphere.ts, src/coords/shape.ts, src/ics/brake.ts, src/model/nbody.ts), same operation order.
# With (u, v) as Dual{2} seeded (1, 0) and (0, 1) the result carries ∂/∂u and ∂/∂v.
# Checked against the JS output by slop/stretch/run2.jl.

# V8's Math.hypot for three arguments.
function hyp3(x::T, y::T, z::T) where {T}
    ax = abs(x); ay = abs(y); az = abs(z)
    mx = ax > ay ? ax : ay; mx = az > mx ? az : mx
    val(mx) == 0.0 && return zero(T)
    sum = zero(T); comp = zero(T)
    for a in (ax, ay, az)
        n = a / mx; summand = n * n - comp; pre = sum + summand; comp = (pre - sum) - summand; sum = pre
    end
    sqrt(sum) * mx
end

function start_state(u::T, v::T, m::Vector{Float64} = [1.0, 1.0, 1.0]) where {T}
    # Lambert → shape vector
    rho2 = u * u + v * v; f = sqrt(1 - rho2 / 4)
    a = u * f; b = v * f; c = 1 - rho2 / 2
    len = hyp3(a, b, c); s1 = a / len; s2 = b / len; s3 = c / len
    # configuration with moment of inertia 1
    m1, m2, m3 = m; M = m1 + m2 + m3
    mu1 = (m1 * m2) / (m1 + m2); mu2 = (m3 * (m1 + m2)) / M
    half = 0.5
    z1 = sqrt(half * (1 + s1)); z2x = (half * s2) / z1; z2y = -(half * s3) / z1
    a1 = sqrt(mu1); a2 = sqrt(mu2)
    cx = (-m3 * z2x) / (M * a2); cy = (-m3 * z2y) / (M * a2); dx = z1 / a1
    q = T[cx + (m2 / (m1 + m2)) * dx, cy, cx - (m1 / (m1 + m2)) * dx, cy, ((m1 + m2) * z2x) / (M * a2), ((m1 + m2) * z2y) / (M * a2)]
    # scale to energy −1: at rest the energy is −U, and U scales as 1 / size
    U = zero(T)
    for i in 0:2, j in i+1:2
        ex = q[2j+1] - q[2i+1]; ey = q[2j+2] - q[2i+2]
        U += (m[i+1] * m[j+1]) / sqrt(ex * ex + ey * ey)
    end
    y = zeros(T, 12)
    for k in 1:6; y[k] = q[k] * U; end
    # centre of mass frame
    MM = 0.0; gx = zero(T); gy = zero(T)
    for i in 0:2; MM += m[i+1]; gx += m[i+1] * y[2i+1]; gy += m[i+1] * y[2i+2]; end
    gx /= MM; gy /= MM
    for i in 0:2; y[2i+1] = y[2i+1] - gx; y[2i+2] = y[2i+2] - gy; end
    y
end
