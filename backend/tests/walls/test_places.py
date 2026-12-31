from app.services.places import solve

FLAT = {"a": 0, "b": 0, "c": 0, "d": 0}


def test_order_follows_what_was_sensed():
    order, _ = solve(["a", "b", "c"], FLAT, {("a", "b"): (-300, None), ("a", "c"): (-100, None)})
    assert order == ["b", "c", "a"]


def test_places_pass_along_a_chain_in_either_direction():
    order, lifts = solve(["a", "b", "c"], FLAT, {("b", "a"): (200, 10), ("b", "c"): (-200, None)})
    assert order == ["c", "b", "a"]
    assert lifts == {"a": 10, "b": 0, "c": 0, "d": 0}  # 最低的不动，不知道高低的也不动


def test_unsensed_screens_stay_where_they_are():
    assert solve(["a", "b", "c", "d"], FLAT, {("a", "c"): (-50, None)})[0] == ["c", "b", "a", "d"]


def test_newer_wins_when_they_disagree_and_missing_screens_are_ignored():
    links = {("a", "b"): (100, None), ("b", "c"): (100, None), ("a", "c"): (-100, None), ("a", "gone"): (5, 5)}
    assert solve(["a", "b", "c"], FLAT, links)[0][0] == "c"
