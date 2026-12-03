# What the run loop asks of a regularization. A regularization decides which chart a state should be
# integrated in, and provides each chart's equations and conversions. The plain chart (the state of the
# plain equations, time as the independent variable) always exists; other charts carry their own clock in
# the state. Nothing here is particular to any system.
#
#   plain_chart(reg)                              the value that names the plain chart
#   select(reg, y, current, plain)                the chart the plain-chart state y should be in, for the
#                                                 plain equations `plain`
#   chart_equations(reg, chart, y, t, plain)      -> (eq, w0): the chart's equations and starting state,
#                                                 for the plain equations `plain` at the state y, time t
#   check_start(reg, y0, plain)                   throws an ArgumentError if the regularization cannot
#                                                 run from y0 (by default it can)
# and of the equations `eq` of a chart (which are also its right-hand side, eq(dw, w)):
#   cartesian!(y, eq, w)                          the plain-chart state of the chart state w, written into y
#   clock(eq, w)                                  the time, as carried in w (with any derivative parts)
#   clock_rate(eq, w)                             d(time)/d(independent variable) at w, a plain number
#
# All values a regularization returns from `plain_chart` and `select` must have one concrete type.

export NoRegularization, plain_chart, select, chart_equations, check_start, cartesian!, clock, clock_rate

function plain_chart end
function select end
function chart_equations end
function cartesian! end
function clock end
function clock_rate end
check_start(reg, y0, plain) = nothing

"No regularization: the plain equations throughout."
struct NoRegularization end
plain_chart(::NoRegularization) = nothing
select(::NoRegularization, y, current, plain) = nothing
