"""自由组合：上下左右随便摆，加一块、拿走一块、断线回来，画面都不从头再来。"""

import pytest
from app.services import bonds, places, walls

PHONE = {"name": "手机", "width": 390, "height": 844, "mm": 0.16}


@pytest.fixture(autouse=True)
def _empty(monkeypatch):
    monkeypatch.setattr(walls, "_walls", {})


class Row:
    """几块屏，用 a、b、c 称呼。"""

    def __init__(self, client, count, show="train"):
        self.client = client
        made = client.post("/api/walls", json={**PHONE, **({"show": show} if show else {})}).json()
        self.code, self.ids = made["wall"]["code"], {"a": made["device_id"]}
        for name in "bcdefgh"[: count - 1]:
            self.add(name)

    def add(self, name, **more):
        made = self.client.post(f"/api/walls/{self.code}/devices", json={**PHONE, **more}).json()
        self.ids[name] = made["device_id"]
        return made["wall"]

    def put(self, name, to, side):
        return self.client.post(f"/api/walls/{self.code}/devices/{self.ids[name]}/beside", json={"to": self.ids[to], "side": side})

    def leave(self, name):
        assert self.client.delete(f"/api/walls/{self.code}/devices/{self.ids[name]}").status_code == 204

    def lose(self, name):
        """断线太久。"""
        walls._known(walls._walls[self.code], 1, self.ids[name]).gone = walls.time.monotonic() - walls.GRACE - 1

    @property
    def wall(self):
        walls._sweep()
        return walls.view(walls._walls[self.code])

    @property
    def map(self):
        names = {v: k for k, v in self.ids.items()}
        cells = {(d["col"], d["row"]): names[d["id"]] for d in self.wall["devices"]}
        wide, tall = (max(c[axis] for c in cells) + 1 for axis in (0, 1))
        return "/".join("".join(cells.get((c, r), ".") for c in range(wide)) for r in range(tall))

    @property
    def order(self):
        names = {v: k for k, v in self.ids.items()}
        return "".join(names[d["id"]] for d in self.wall["devices"])


@pytest.mark.parametrize("side, looks", [("left", "ba"), ("right", "ab"), ("up", "b/a"), ("down", "a/b")])
def test_two_screens_go_any_way_round(client, side, looks):
    row = Row(client, 2)
    assert row.put("b", "a", side).status_code == 200
    assert row.map == looks


def test_three_screens_can_be_dragged_around_from_any_of_them(client):
    row = Row(client, 3)
    assert row.map == "abc"
    row.put("c", "a", "left")
    assert row.map == "cab"
    row.put("c", "a", "right")  # 插到中间
    assert row.map == "acb"
    row.put("b", "a", "down")
    assert (row.map, row.order) == ("ac/b.", "cab")
    row.put("b", "a", "up")
    assert (row.map, row.order) == ("b./ac", "bac")
    row.put("b", "c", "up")
    assert row.map == ".b/ac"


def test_from_the_left_to_the_top_while_playing_does_not_start_over(client):
    row = Row(client, 2)
    row.put("b", "a", "left")
    row.client.post(f"/api/walls/{row.code}/arranging", json={"on": False})
    before = row.wall
    row.put("b", "a", "up")
    assert row.map == "b/a"
    assert (row.wall["epoch"], row.wall["arranging"]) == (before["epoch"], False)


def test_taking_one_away_and_putting_it_back_keeps_everything(client):
    row = Row(client, 3)
    row.client.post(f"/api/walls/{row.code}/arranging", json={"on": False})
    before = row.wall
    row.leave("b")
    assert row.map == "ac" and row.wall["epoch"] == before["epoch"]
    back = row.add("b", was=row.ids["b"])
    assert row.map == "abc" and back["epoch"] == before["epoch"] and not back["arranging"]
    assert [d["tint"] for d in back["devices"]] == [d["tint"] for d in before["devices"]]


@pytest.mark.parametrize("shape", [[], [("c", "a", "down")], [("b", "a", "down"), ("c", "b", "down")]])
def test_a_lost_screen_comes_back_to_the_same_place(client, shape):
    row = Row(client, 3)
    for one in shape:
        row.put(*one)
    before = row.wall["devices"]
    row.client.patch(f"/api/walls/{row.code}/devices/{row.ids['b']}", json={"lift": 12})
    for name in "abc":
        row.lose(name)
        assert len(row.wall["devices"]) == 2
        walls.connected(1, row.code, row.ids[name], True)
        assert [d["id"] for d in row.wall["devices"]] == [d["id"] for d in before], name
        assert [(d["col"], d["row"]) for d in row.wall["devices"]] == [(d["col"], d["row"]) for d in before]
    assert row.wall["devices"][row.order.index("b")]["lift"] == 12


def test_the_opener_gets_the_choice_back(client):
    row = Row(client, 2)
    row.lose("a")
    assert row.wall["host"] == row.ids["b"]
    walls.connected(1, row.code, row.ids["a"], True)
    assert row.wall["host"] == row.ids["a"]


def test_a_place_taken_meanwhile_is_made_free_again(client):
    row = Row(client, 3)
    row.lose("b")
    row.put("c", "a", "left")
    row.put("c", "a", "right")
    row.add("d")
    walls.connected(1, row.code, row.ids["b"], True)
    assert row.map == "abcd"


def test_everyone_asleep_does_not_break_it_up(client):
    row = Row(client, 2)
    row.lose("a")
    row.lose("b")
    walls._sweep()
    walls.connected(1, row.code, row.ids["b"], True)
    walls.connected(1, row.code, row.ids["a"], True)
    assert row.map == "ab"


def test_a_screen_that_left_by_itself_is_not_pulled_back(client):
    row = Row(client, 2)
    row.leave("b")
    with pytest.raises(Exception):
        walls.connected(1, row.code, row.ids["b"], True)
    assert row.map == "a"


def test_once_placed_by_hand_tapping_keeps_it(client):
    row = Row(client, 2)
    row.put("b", "a", "up")
    for name in "ab":
        client.post(f"/api/walls/{row.code}/devices/{row.ids[name]}/bring", json={"item_id": None})
    assert row.map == "b/a" and not row.wall["arranging"]


def test_nonsense_places_are_refused(client):
    row = Row(client, 2)
    assert row.put("a", "a", "up").status_code == 404
    assert row.put("a", "b", "behind").status_code == 422


def test_the_show_follows_who_is_here_until_someone_chooses(client, monkeypatch):
    said = {"kind": "self"}
    monkeypatch.setattr(bonds, "between", lambda conn, people: said["kind"])
    row = Row(client, 1, show=None)
    assert row.wall["show"] == "walk"
    for kind, show in (("couple", "heart"), ("family", "table"), ("friends", "ring"), (None, "ring")):
        said["kind"] = kind
        assert row.add("b")["show"] == show
    client.post(f"/api/walls/{row.code}/show", json={"show": "train"})
    said["kind"] = "couple"
    assert row.add("c")["show"] == "train"


def test_eight_screens_in_every_shape_stay_in_one_piece():
    cells = {name: (i, 0) for i, name in enumerate("abcdefgh")}
    for step in range(200):
        name, to = "abcdefgh"[step * 5 % 8], "abcdefgh"[(step * 5 + 1 + step % 7) % 8]
        cells = places.close(places.beside(cells, name, to, list(places.SIDES)[step % 4]))
        assert len(set(cells.values())) == 8 and places._touching(cells, "a") == set(cells)
        assert sorted(places.trail(cells)) == list("abcdefgh")
        assert min(c for c, _ in cells.values()) == min(r for _, r in cells.values()) == 0
