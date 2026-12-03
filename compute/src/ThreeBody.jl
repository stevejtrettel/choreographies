# ThreeBody: high-precision integration of the planar three-body problem, with derivatives and
# switching Levi-Civita regularization. See compute/README.md.
#
# engine/     knows no particular system: numbers and derivatives, the chart interface, the run loop,
#             derivatives at fixed time, the integrators.
# threebody/  the model: the three-body equations, energy, and the switching Levi-Civita charts.
module ThreeBody
include("engine/numbers.jl")
include("engine/regularization.jl")
include("engine/equations.jl")
include("threebody/cartesian.jl")
include("threebody/levicivita.jl")
include("engine/fixedtime.jl")
include("engine/run.jl")
include("engine/forwarddiff.jl")
include("engine/integrators/common.jl")
include("engine/integrators/vern9.jl")
include("engine/integrators/taylor.jl")
end
