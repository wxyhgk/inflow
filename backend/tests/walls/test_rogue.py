"""一起闯：地图走得通、打怪、鼓一下才打人、互相救、三选一、机器人能打完。"""

from random import Random

import pytest
from app.main import app
from app.services import rogue, shows, walls
from fastapi.testclient import TestClient

PHONE = {"name": "手机", "width": 390, "height": 844, "mm": 0.16}
SCREENS = [{"id": str(i), "cells": [(7 * i + c, r) for c in range(7) for r in range(12)]} for i in range(3)]


def start(*things, floor=1, seed=1):
    game = rogue.new([{"id": str(i), "tint": i, "thing": thing} for i, thing in enumerate(things)])
    game["floor"] = floor
    assert rogue.lay(game, SCREENS[: len(things)], 0, Random(seed))
    return game


def alone(game, *foes):
    """清空场地，只留一个人在 (3, 5) 和指定的怪。"""
    game.update(rocks=[], hearts=[], _cells={tuple(c) for s in SCREENS[:2] for c in s["cells"]})
    game["foes"] = [rogue._new(game, kind, cell, 0, hp) for kind, cell, hp in foes]
    game["heroes"][0].update(c=3, r=5)
    return game["heroes"][0]


@pytest.mark.parametrize("floor", [1, 3, 5])
def test_every_floor_can_be_walked_and_starts_at_home(floor):
    for seed in range(15):
        game = start("sea", "run", "cook", floor=floor, seed=seed)
        far = rogue._reach(game["_cells"], (game["heroes"][0]["c"], game["heroes"][0]["r"]))
        spots = [(o["c"], o["r"]) for o in [*game["heroes"], *game["foes"]]]
        assert len(set(spots)) == len(spots) and all(s in far for s in spots)
        assert [h["c"] // 7 for h in game["heroes"]] == [0, 1, 2], "从自己的屏里出发"
        assert any(f["kind"] == "boss" for f in game["foes"]) == (floor == rogue.LAST)


def test_a_foe_warns_before_it_hits_and_can_be_dodged():
    game = start("hike", "sea")
    hero = alone(game, ("stone", (4, 5), 9))
    rogue.step(game, "0", 1, 0, 1000, Random(1))
    assert game["foes"][0]["hp"] == 8 and game["foes"][0]["wind"] and hero["hp"] == hero["max"]
    rogue.step(game, "0", -1, 0, 2000, Random(1))
    assert hero["hp"] == hero["max"] and not game["foes"][0]["wind"], "退开就打不到"
    assert not rogue.step(game, "0", 1, 0, 2010, Random(1)), "点得太快不算"


def test_friends_pull_each_other_up_and_it_ends_when_all_are_down():
    game = start("hike", "sea")
    hero = alone(game, ("stone", (0, 0), 9))
    friend = game["heroes"][1]
    friend.update(c=4, r=5, down=True, hp=0)
    rogue.step(game, "0", 5, 0, 1000, Random(1))
    assert not friend["down"] and friend["hp"] == 2 and (hero["c"], hero["r"]) == (3, 5)
    for one in game["heroes"]:
        one["down"] = True
    rogue._settle(game, 2000, Random(1))
    assert game["over"] == {"won": False, "at": 2000}


def test_walking_past_a_friend_does_not_push_them():
    game = start("hike", "sea")
    hero = alone(game, ("stone", (0, 11), 9))
    friend = game["heroes"][1]
    friend.update(c=4, r=5)
    rogue.step(game, "0", 1, 0, 1000, Random(1))
    assert (hero["c"], friend["c"]) == (5, 4), "跳过去，同伴留在原地"
    game["_cells"] -= {(3, 5)}
    rogue.step(game, "0", -1, 0, 2000, Random(1))
    assert (hero["c"], friend["c"]) == (4, 5), "那边没地方落脚才换位"


def test_what_you_did_decides_what_you_can_do():
    far = start("music", "sea")
    alone(far, ("blob", (6, 5), 1))
    rogue.step(far, "0", 1, 0, 1000, Random(1))
    assert not far["foes"] and far["door"], "隔三格也打得到，清完就有气球"
    sweep = start("sea", "run")
    alone(sweep, ("blob", (4, 5), 1), ("blob", (2, 5), 1), ("stone", (0, 0), 4))
    rogue.step(sweep, "0", 1, 0, 1000, Random(1))
    assert [f["kind"] for f in sweep["foes"]] == ["stone"]


def test_everyone_picks_then_goes_down_together():
    game = start("sea", "run")
    rogue._leave(game, 1000, Random(1))
    offers = [h["offer"] for h in game["heroes"]]
    assert all(len(set(o)) == 3 for o in offers)
    assert "sweep" not in offers[0] and "swift" not in offers[1], "已经会的不再给"
    assert not rogue.pick(game, "0", "nope", 1, Random(1))
    rogue.pick(game, "0", offers[0][0], 1, Random(1))
    assert game["phase"] == "pick", "等另一个人"
    rogue.pick(game, "1", offers[1][0], 1, Random(1))
    assert (game["phase"], game["floor"]) == ("map", 2)


def test_two_phones_over_http(monkeypatch, client):
    monkeypatch.setattr(walls, "_walls", {})
    monkeypatch.setattr(shows, "_passes", {})
    monkeypatch.setattr(shows, "_codes", {})
    monkeypatch.setenv("LIFELIST_LAN", "1")
    phone = TestClient(app, client=("192.168.1.30", 5000))
    one, two = [phone.post("/api/shows/rogue/enter", json=PHONE).json() for _ in range(2)]
    code, ids = one["wall"]["code"], [one["device_id"], two["device_id"]]
    base = f"/api/shows/pass/{one['key']}/walls/{code}"
    screens = [{"id": i, "cells": [list(c) for c in s["cells"]]} for i, s in zip(ids, SCREENS)]
    wall = phone.post(f"{base}/floor", json={"screens": screens}).json()
    game = wall["game"]
    assert game["phase"] == "play" and [h["id"] for h in game["heroes"]] == ids
    assert not [k for k in game if k.startswith("_")]
    monkeypatch.setattr(walls, "now", lambda: 10**13)
    before = game["heroes"][0]
    assert phone.post(f"{base}/devices/{ids[0]}/step", json={"right": 0, "up": 3}).status_code == 204
    after = walls.look(code)["game"]["heroes"][0]
    assert after["at"] != before["at"] or after["hit"]
    assert phone.post(f"{base}/devices/{ids[1]}/step", json={"right": 0, "up": 3}).status_code == 404, "不能动别人的小人"
    third = phone.post("/api/shows/rogue/enter", json=PHONE).json()
    assert len(third["wall"]["game"]["heroes"]) == 3 and third["wall"]["game"]["moves"], "中途来的人直接加入"
    assert phone.delete(f"{base}/devices/{ids[0]}").status_code == 204
    assert len(walls.look(code)["game"]["heroes"]) == 2
