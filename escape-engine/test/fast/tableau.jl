# The integrator's coefficients against the algebraic conditions a Runge–Kutta method must satisfy.
# For every rooted tree t of order ≤ p:  Σ_i w_i Φ_i(t) = 1/γ(t), where Φ and γ are defined recursively.
# There are 1, 1, 2, 4, 9, 20, 48, 115 trees of orders 1…8: 200 in all. Everything in 256-bit.

using Test
using EscapeEngine: tableau

struct RootedTree
    kids::Vector{RootedTree}
    order::Int
end

"All rooted trees of each order 1…N: a tree is a multiset of smaller trees hung from a root."
function rooted_trees(N::Int)
    by_order = [RootedTree[] for _ in 1:N]
    push!(by_order[1], RootedTree(RootedTree[], 1))
    smaller = copy(by_order[1])
    for n in 2:N
        function choose(from::Int, remaining::Int, chosen::Vector{RootedTree})
            if remaining == 0
                push!(by_order[n], RootedTree(copy(chosen), n)); return
            end
            for idx in from:length(smaller)
                t = smaller[idx]
                t.order <= remaining || continue
                push!(chosen, t); choose(idx, remaining - t.order, chosen); pop!(chosen)
            end
        end
        choose(1, n - 1, RootedTree[])
        append!(smaller, by_order[n])
    end
    by_order
end

density(t::RootedTree) = t.order * prod((density(k) for k in t.kids); init = big(1))

"Φ_i(t) for the 12 stages: 1 for the single node; otherwise the product over children of Σ_j a_ij Φ_j(child)."
function elementary_weights(t::RootedTree, A::Matrix{BigFloat})
    Φ = ones(BigFloat, 12)
    for k in t.kids
        Φ .*= A * elementary_weights(k, A)
    end
    Φ
end

@testset "tableau" begin
    setprecision(BigFloat, 256)
    tab = tableau(BigFloat)
    A = zeros(BigFloat, 12, 12)
    for i in 1:12, (j, aij) in tab.a[i]
        A[i, j] = aij
    end
    weights(list) = (w = zeros(BigFloat, 12); for (j, x) in list; w[j] = x; end; w)
    b = weights(tab.b); b5 = b .- weights(tab.er); b3 = weights(tab.bhh)

    trees = rooted_trees(8)
    @test record("tableau", "trees of orders 1 to 8 number 1, 1, 2, 4, 9, 20, 48, 115", length.(trees) == [1, 1, 2, 4, 9, 20, 48, 115])

    residual(w, t) = abs(sum(w .* elementary_weights(t, A)) - 1 / density(t))
    worst(w, orders) = maximum(residual(w, t) for n in orders for t in trees[n])

    # row 1: the main weights satisfy all 200 conditions through order 8
    @test record("tableau 1", "main weights, all 200 conditions through order 8: largest residual", worst(b, 1:8), 1e-26)
    # row 2: each node equals the sum of its row
    @test record("tableau 2", "nodes against row sums: largest difference", maximum(abs(tab.c[i] - sum(A[i, :])) for i in 1:12), 1e-27)
    # row 3: the embedded weights have the orders the error estimate assumes
    @test record("tableau 3", "order-5 weights through order 5: largest residual", worst(b5, 1:5), 1e-25)
    @test record("tableau 3", "order-3 weights through order 3: largest residual", worst(b3, 1:3), 1e-25)
    # row 4: and no higher (so the estimates are estimates of the right things)
    @test record("tableau 4", "order-5 weights violate an order-6 condition by more than 1e-4", worst(b5, 6:6) > 1e-4)
    @test record("tableau 4", "order-3 weights violate an order-4 condition by more than 1e-3", worst(b3, 4:4) > 1e-3)
    println(RESULTS[], "tableau 4\tmeasured violations\torder 6: ", Float64(worst(b5, 6:6)), "\torder 4: ", Float64(worst(b3, 4:4)))
end
