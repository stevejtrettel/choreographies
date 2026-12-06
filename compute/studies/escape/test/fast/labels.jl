# Labels: syzygies, pair tokens, the label of a run, and the extras in the runner's file.
# The reference labels in "labels 4" are those the experiment slop/escape-engine-experiments/itinerary.jl saved for the rings window
# (output/escape-engine/experiments/itinerary-rings.txt, 2026-11-24), which reproduced the counts of the earlier
# escape-strips work (first count 11, middle counts 21 to 65 in steps of 2).

using Test
using ThreeBody, Escape
import Escape: Itinerary, record!

@testset "labels" begin
    raises(f) = try f(); false catch; true end
    # the middle body of collinear and nearly collinear triangles
    line(x1, x2, x3; lift = 0.0) = [x1, 0.0, x2, 0.0, x3, lift, 0, 0, 0, 0, 0, 0.0]
    @test record("labels 1", "on a line 1, 3, 2: body 3 is in the middle", middle_body(line(-1.0, 1.0, 0.2)) == 3)
    @test record("labels 1", "on a line 2, 1, 3: body 1 is in the middle", middle_body(line(0.0, -1.0, 2.0)) == 1)
    @test record("labels 1", "on a line 1, 2, 3: body 2 is in the middle", middle_body(line(-1.0, 0.3, 2.0)) == 2)
    @test record("labels 1", "slightly off the line the middle is the same", middle_body(line(-1.0, 1.0, 0.2; lift = 0.05)) == 3)
    equilateral = [0.0, 0.0, 1.0, 0.0, 0.5, sqrt(3) / 2, 0, 0, 0, 0, 0, 0.0]
    @test record("labels 1", "an equilateral triangle has no middle body", middle_body(equilateral) == 0)
    @test record("labels 1", "the signed area changes sign when body 3 crosses the line of 1 and 2",
        signed_area(line(-1.0, 1.0, 0.2; lift = 0.1)) > 0 > signed_area(line(-1.0, 1.0, 0.2; lift = -0.1)))

    # recording: one middle per change of sign, none without a change
    it = Itinerary(line(-1.0, 1.0, 0.2; lift = 0.3))
    for lift in (0.2, 0.1, -0.1, -0.2, -0.05, 0.05, 0.2)
        record!(it, line(-1.0, 1.0, 0.2; lift))
    end
    @test record("labels 2", "body 3 crossing the line 1-2 twice gives the middles 3, 3", it.middles == Int8[3, 3])
    it = Itinerary(line(-1.0, 1.0, 0.2; lift = 0.3)); record!(it, line(-1.0, 1.0, 0.2; lift = 0.1)); record!(it, line(-1.0, 1.0, 0.2; lift = 0.4))
    @test record("labels 2", "no change of sign, no syzygy", isempty(it.middles))

    # tokens
    @test record("labels 3", "1 3 1 3 1 is the pair 1-3 with count 5", pair_tokens([1, 3, 1, 3, 1]) == [(1, 3, 5)])
    @test record("labels 3", "a run of 3 is not a token", isempty(pair_tokens([1, 3, 1])) && isempty(pair_tokens([2, 3, 2, 1])))
    @test record("labels 3", "a run of exactly 4 is", pair_tokens([2, 3, 2, 3]) == [(2, 3, 4)])
    @test record("labels 3", "two pairs in turn (the shared middle belongs to the first run)", pair_tokens([1, 3, 1, 3, 1, 2, 1, 2, 1, 2]) == [(1, 3, 5), (1, 2, 6)])
    @test record("labels 3", "the pair is written smaller body first", pair_tokens([3, 1, 3, 1]) == [(1, 3, 4)])
    @test record("labels 3", "a repeated middle breaks a run", pair_tokens([1, 3, 1, 1, 3, 1, 3]) == [(1, 3, 4)])
    @test record("labels 3", "a syzygy with no middle (0) breaks a run", pair_tokens([1, 3, 0, 3, 1, 3, 1, 3]) == [(1, 3, 5)])
    @test record("labels 3", "the same pair again after too short a run to be a token is merged", pair_tokens([1, 3, 1, 3, 2, 2, 3, 1, 3, 1]) == [(1, 3, 8)])
    @test record("labels 3", "nothing from an empty or single sequence", isempty(pair_tokens(Int8[])) && isempty(pair_tokens([2])))
    @test record("labels 3", "text of a label", label_text([(1, 3, 11), (2, 3, 25)], 2) == "13x11,23x25,>2" && label_text([(1, 3, 9)], 0) == "13x9" &&
        label_text(Tuple{Int,Int,Int}[], 0) == "-" && label_text(Tuple{Int,Int,Int}[], 3) == ">3")

    # whole runs against the labels the experiment saved (equal masses, level-11 points of the rings window)
    M = (1, 1, 1)
    run(L, a, b; label = true, masses = M) = decide(Vern9Method(), start_state(reduce_name(L, a, b), masses, Float64; derivatives = true), masses, 1e-12; label)
    saved = [((1102, -166), :escaped, 1, 24, "13x9,>1"),
             ((1105, -248), :escaped, 2, 55, "13x11,23x25,13x11,>2"),
             ((1134, -208), :escaped, 1, 87, "13x11,23x69,>1"),
             ((1153, -219), :escaped, 1, 102, "13x11,23x59,13x13,23x9,>1"),
             ((1123, -238), :escaped, 3, 147, "13x11,23x43,13x9,23x9,13x7,12x10,>3"),
             ((1107, -170), :uncertain, 0, 79, "13x19"),
             ((1160, -233), :uncertain, 0, 110, "13x11,23x47,13x9,23x5,12x5")]
    # Outcome and body are reproducible for all seven. The syzygy count and label are compared only for the
    # four starts where they did not change when the start was nudged by one unit in the last place
    # (positions 1 and 4, and the derivative seeds of both; 2026-12-02). For (1102, −166), (1123, −238) and
    # (1107, −170) such a nudge changed the count or the label, so they are not reproducible quantities.
    stable_label = Set([(1105, -248), (1134, -208), (1153, -219), (1160, -233)])
    ok = true; ok_label = true; text = String[]
    for ((a, b), outcome, body, n, label) in saved
        r = run(11, a, b)
        good = r.outcome === outcome && r.body == body
        good_label = !((a, b) in stable_label) || (r.syzygies == n && r.label == label)
        (good && good_label) || push!(text, "(11, $a, $b): $(r.outcome) $(r.body) $(r.syzygies) $(r.label)")
        ok &= good; ok_label &= good_label
    end
    isempty(text) || println(join(text, "\n"))
    @test record("labels 4", "7 starts of the rings window: outcome and body as the experiment saved them", ok)
    @test record("labels 4", "4 of them (those stable under 1-ulp nudges): syzygy count and label as saved", ok_label)

    # watching the syzygies does not change the run; without it the fields are -1 and ""
    with = run(11, 1105, -248); without = run(11, 1105, -248; label = false)
    @test record("labels 5", "with and without labels: same outcome, body, time, steps, stretch", with.outcome === without.outcome && with.body == without.body &&
        with.t == without.t && with.steps == without.steps && with.stretch == without.stretch && with.E_star == without.E_star)
    @test record("labels 5", "without labels: syzygies -1, label empty", without.syzygies == -1 && without.label == "")
    @test record("labels 5", "the pair left behind is bound and its elements are given either way", 0 < with.a_pair < 10 && 0 <= with.e_pair < 1 && with.a_pair == without.a_pair)
    und = run(11, 1107, -170)
    @test record("labels 5", "no escape: no elements of a pair", isnan(und.a_pair) && isnan(und.e_pair))

    # the mirror start (equal masses): the same label with bodies 1 and 2 exchanged
    swap(label) = replace(label, "13" => "#", "23" => "13", ">1" => "@", ">2" => ">1")
    swapped(label) = replace(replace(swap(label), "#" => "23"), "@" => ">2")
    m = run(11, 1105, 248)
    @test record("labels 6", "the mirror start has the label with bodies 1 and 2 exchanged, and the same count", m.label == swapped(with.label) && m.syzygies == with.syzygies)
    @test record("labels 6", "(and that is a different label, so the check can fail)", m.label != with.label)

    # the runner with extras
    dir = mktempdir(); path = joinpath(dir, "extras.txt"); names = [reduce_name(11, 1105, -248), reduce_name(11, 1107, -170), reduce_name(11, 1102, -166)]
    run_many(names, path; extras = true)
    settings, rows = read_results(path); lines = readlines(path)
    @test record("labels 7", "the settings line says extras, the column line names the four more fields", occursin("extras=true", settings) && endswith(lines[2], "syzygies label a_pair e_pair"))
    @test record("labels 7", "each line has 25 fields", all(length(split(l)) == 25 for l in lines[3:end]) && length(lines) == 5)
    byname = Dict(r.name => r for r in rows)
    @test record("labels 7", "the labels read back", byname[names[1]].label == "13x11,23x25,13x11,>2" && byname[names[1]].syzygies == 55 && byname[names[2]].label == "13x19")
    @test record("labels 7", "a file made with extras refuses a call without them, and the other way round", raises(() -> run_many(names, path)) &&
        (run_many(names[1:1], joinpath(dir, "plain.txt")); raises(() -> run_many(names[1:1], joinpath(dir, "plain.txt"); extras = true))))
    @test record("labels 7", "without extras the file is as before: 21 fields, no word extras", (l = readlines(joinpath(dir, "plain.txt")); length(split(l[3])) == 21 && !occursin("extras", l[1])))
    @test record("labels 7", "the subdivision reads a file with extras", length(Escape.load_points(path, 11)) == 3)
end
