# The coefficients of the integrator, read from data/dop853.txt and converted to a number type.
#
# Twelve stages. For stage i: its node c[i], and the nonzero couplings a[i] = [(j, a_ij), …] to earlier
# stages. b: the weights of the order-8 result. er: the weights of its difference from the order-5 result.
# bhh: the weights of the order-3 result (on stages 1, 9, 12).

export Tableau, tableau, basetype

struct Tableau{T}
    c::Vector{T}
    a::Vector{Vector{Tuple{Int,T}}}
    b::Vector{Tuple{Int,T}}
    er::Vector{Tuple{Int,T}}
    bhh::Vector{Tuple{Int,T}}
end

const DATA_FILE = joinpath(@__DIR__, "..", "data", "dop853.txt")

"The number type underneath: T for a plain T, T for Dual{N,T}."
basetype(::Type{T}) where {T} = T
basetype(::Type{Dual{N,T}}) where {N,T} = T

"A decimal string as a number of type T, correctly rounded."
number(::Type{Float64}, s::AbstractString) = parse(Float64, s)
number(::Type{BigFloat}, s::AbstractString) = parse(BigFloat, s)
number(::Type{T}, s::AbstractString) where {T} = setprecision(BigFloat, 256) do
    T(parse(BigFloat, s))
end

function read_tableau(::Type{T}) where {T}
    c = zeros(T, 12)
    a = [Tuple{Int,T}[] for _ in 1:12]
    b = Tuple{Int,T}[]; er = Tuple{Int,T}[]; bhh = Tuple{Int,T}[]
    for line in eachline(DATA_FILE)
        (isempty(line) || startswith(line, "#")) && continue
        p = split(line)
        if p[1] == "c"
            c[parse(Int, p[2])] = number(T, p[3])
        elseif p[1] == "a"
            push!(a[parse(Int, p[2])], (parse(Int, p[3]), number(T, p[4])))
        else
            target = p[1] == "b" ? b : p[1] == "er" ? er : p[1] == "bhh" ? bhh : error("unknown entry $(p[1])")
            push!(target, (parse(Int, p[2]), number(T, p[3])))
        end
    end
    Tableau{T}(c, a, b, er, bhh)
end

const TABLEAUS = IdDict{Any,Any}()

"The tableau in the base type T (read once per type)."
function tableau(::Type{T}) where {T}
    get!(() -> read_tableau(T), TABLEAUS, T)::Tableau{T}
end
