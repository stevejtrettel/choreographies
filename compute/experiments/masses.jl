# The masses and start domain of an experiment, from the environment variable MASSES (e.g. MASSES=1,1,2).
# Without it: equal masses and the wedge, and file names as before. With it: the masses are scaled to total 3
# (the convention; see the brief), the domain is start_domain(masses), and TAG (e.g. "-1-1-2") is appended to
# output names so the equal-mass files are not overwritten.
const HAS_MASSES = haskey(ENV, "MASSES")
const RAW_MASSES = HAS_MASSES ? parse.(Float64, split(ENV["MASSES"], ",")) : [1.0, 1.0, 1.0]
const MASSES = HAS_MASSES ? Tuple(RAW_MASSES .* (3 / sum(RAW_MASSES))) : (1, 1, 1)
const TAG = HAS_MASSES ? "-" * replace(ENV["MASSES"], "," => "-") : ""
const INSIDE = EscapeEngine.start_domain(MASSES)
# EXTRAS=1 in the environment: every result line also carries the syzygy count, the bound-pair label and the elements
# of the pair left behind (src/labels.jl). A file is made with or without them, so such runs cannot reuse plain files.
const EXTRAS = haskey(ENV, "EXTRAS")
"Every start of levels ≤ L in the domain."
level_names(L) = unique([reduce_name(L, a, b) for a in -(2^L - 1):2^L-1 for b in -(2^L - 1):2^L-1 if INSIDE(reduce_name(L, a, b))])
