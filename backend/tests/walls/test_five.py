"""五子棋：轮流下、连成五个就赢、悔棋、换人先下。"""

import pytest
from app.main import app
from app.services import five, shows, walls
from fastapi.testclient import TestClient

PHONE = {"name": "手机", "width": 390, "height": 844, "mm": 0.16}
TWO = [{"id": "a", "tint": 0, "thing": "sea"}, {"id": "b", "tint": 1, "thing": "ski"}]


def play(game, *cells):
    for c, r in cells:
        game = five.place(game, c, r, len(game["stones"]), 1)
    return game


@pytest.mark.parametrize("way", [(1, 0), (0, 1), (1, 1), (1, -1)])
def test_five_in_a_row_wins_in_every_direction(way):
    """中间最后补上也算；赢了以后不能再下。"""
    cells = []
    for i, k in enumerate([0, 1, 3, 4, 2]):
        cells += [(10 + way[0] * k, 10 + way[1] * k), (30 + i * 2, 1)]
    before = play(five.new(TWO), *cells[:-2])
    assert before["won"] is None
    won = play(before, cells[-2])
    assert won["won"]["side"] == 0 and len(won["won"]["cells"]) == 5
    assert play(won, (0, 0)) == won
    assert five.undo(won)["won"] is None


def test_taken_cells_and_late_taps_do_nothing():
    game = play(five.new(TWO), (1, 1))
    assert play(game, (1, 1)) == game
    assert five.place(game, 2, 2, 0, 1) == game, "同时点的，后到的不算"


def test_three_people_take_turns_and_four_is_not_enough():
    game = five.new([*TWO, {"id": "c", "tint": 2, "thing": "cook"}])
    for k in range(4):
        game = play(game, (k, 0), (k * 2, 5), (k * 2, 7))
    assert game["won"] is None
    assert play(game, (4, 0))["won"]["side"] == 0


def test_a_game_across_two_phones(client, monkeypatch):
    monkeypatch.setattr(walls, "_walls", {})
    monkeypatch.setattr(shows, "_passes", {})
    monkeypatch.setattr(shows, "_codes", {})
    monkeypatch.setenv("LIFELIST_LAN", "1")
    phone = TestClient(app, client=("192.168.1.30", 5000))
    one, two = [phone.post("/api/shows/five/enter", json=PHONE).json() for _ in range(2)]
    code = one["wall"]["code"]
    sides = two["wall"]["game"]["sides"]
    assert {s["id"] for s in sides} == {one["device_id"], two["device_id"]}

    def tap(who, c, r):
        n = len(walls.look(code)["game"]["stones"])
        answer = phone.post(f"/api/shows/pass/{who['key']}/walls/{code}/stones", json={"c": c, "r": r, "n": n})
        assert answer.status_code == 200, answer.text
        return answer.json()["game"]

    tap(one, 3, 3)
    game = tap(one, 4, 4)  # 对方伸手点在我的屏上，也算对方的
    assert len(game["stones"]) == 2
    third = phone.post("/api/shows/five/enter", json=PHONE).json()
    assert len(third["wall"]["game"]["stones"]) == 2, "下到一半有人进来，棋还在"
    assert len(third["wall"]["game"]["sides"]) == 2
    base = f"/api/shows/pass/{two['key']}/walls/{code}"
    assert len(phone.delete(f"{base}/stones/last").json()["game"]["stones"]) == 1
    again = phone.post(f"{base}/arranging", json={"on": False}).json()["game"]
    assert not again["stones"] and len(again["sides"]) == 3
    assert phone.post(f"/api/shows/pass/nobody/walls/{code}/stones", json={"c": 1, "r": 1, "n": 0}).status_code == 404
