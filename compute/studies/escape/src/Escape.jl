# Escape: the escape-map study, one use of the library ThreeBody (see compute/README.md §2).
# Lattice names on the shape disk, the start map, escape detection, verdicts, syzygy labels, the runner
# and adaptive subdivision.
#
# No file in this folder may be named escape.jl: on a case-insensitive file system (macOS) it is the same
# file as this one.
module Escape
using ThreeBody
include("names.jl")
include("startmap.jl")
include("stretch.jl")
include("escape_quantities.jl")
include("labels.jl")
include("verdict.jl")
include("runner.jl")
include("refine.jl")
end
