# ThreeBody: high-precision integration of the planar three-body problem, with derivatives and
# switching Levi-Civita regularization. See compute/README.md.
module ThreeBody
include("numbers.jl")
include("tableau.jl")
include("dop853.jl")
include("cartesian.jl")
include("regularization.jl")
include("levicivita.jl")
include("fixedtime.jl")
include("run.jl")
include("forwarddiff.jl")
include("integrators/common.jl")
include("integrators/vern9.jl")
include("integrators/taylor.jl")
end
