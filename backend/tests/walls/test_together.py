"""一起玩的三种：谁开的谁选，点一座楼就报了数，别人只看得到点的那一件是哪一类。"""

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app
from app.services import walls

PHONE = {"name": "手机", "width": 390, "height": 844, "mm": 0.16}


@pytest.fixture(autouse=True)
def _empty(monkeypatch):
    monkeypatch.setattr(walls, "_walls", {})


@pytest.fixture
def three(client):
    made = client.post("/api/walls", json={**PHONE, "show": "train"}).json()
    code = made["wall"]["code"]
    rest = [client.post(f"/api/walls/{code}/devices", json=PHONE).json()["device_id"] for _ in range(2)]
    return code, [made["device_id"], *rest]


def owner():
    """开了局域网以后，坐在这台电脑前的主人。"""
    return TestClient(app, client=("127.0.0.1", 5000))


def done(client, title):
    return client.post("/api/items", json={"title": title, "status": "done"}).json()["id"]


def bring(client, code, device, item=None):
    return client.post(f"/api/walls/{code}/devices/{device}/bring", json={"item_id": item})


def test_tapping_in_turn_sets_the_order_and_then_it_starts(client, three):
    code, (a, b, c) = three
    order = lambda wall: [d["id"] for d in wall["devices"]]
    assert order(bring(client, code, c).json()) == [c, a, b]
    second = bring(client, code, b).json()
    assert order(second) == [c, b, a] and second["arranging"]
    last = bring(client, code, a).json()
    assert order(last) == [c, b, a] and not last["arranging"]
    assert last["epoch"] > walls.now()
    assert len({d["tint"] for d in last["devices"]}) == 3


def test_changing_the_thing_keeps_the_place_and_it_can_be_taken_back(client, three):
    code, (a, b, _) = three
    hike, read = done(client, "爬山"), done(client, "读书")
    bring(client, code, b, hike)
    changed = bring(client, code, b, read).json()["devices"]
    assert (changed[0]["id"], changed[0]["thing"]) == (b, "read")
    back = client.delete(f"/api/walls/{code}/devices/{b}/bring").json()["devices"]
    assert all(d["thing"] is None and d["called"] is None for d in back)


def test_only_my_own_finished_things_can_be_brought_and_words_never_leave(client, three):
    code, (a, *_) = three
    wish = client.post("/api/items", json={"title": "想去爬山"}).json()["id"]
    assert bring(client, code, a, wish).status_code == 404
    assert bring(client, code, a, 999999).status_code == 404
    mine = client.get(f"/api/walls/{code}/devices/{a}/mine").json()["things"]
    assert 0 < len(mine) <= walls.MOST_MINE and all(set(t) == {"id", "icon"} for t in mine)
    seen = bring(client, code, a, mine[0]["id"]).json()
    assert set(seen["devices"][0]) == {"id", "name", "width", "height", "mm", "lift", "tint", "thing", "called", "col", "row", "who"}


def test_hidden_things_are_never_offered_or_brought(client, three):
    code, (a, *_) = three
    secret = done(client, "跳伞")
    conn = db.connect()
    conn.execute("INSERT INTO bonds (id, kind, name, created_at) VALUES (77, 'couple', '', '2026-12-30T00:00:00Z')")
    conn.execute("INSERT INTO bond_hidden (bond_id, item_id) VALUES (77, ?)", (secret,))
    conn.commit()
    conn.close()
    assert secret not in [t["id"] for t in client.get(f"/api/walls/{code}/devices/{a}/mine").json()["things"]]
    assert bring(client, code, a, secret).status_code == 404
    assert "skydive" not in client.post("/api/walls", json=PHONE).json()["wall"]["lamps"]


def test_the_one_who_opened_chooses_for_everyone(client, three, monkeypatch):
    monkeypatch.setenv("LIFELIST_LAN", "1")
    code, (a, *_) = three
    bring(client, code, a)
    guest = TestClient(app, client=("192.168.1.30", 5000))
    guest.post("/api/join", json={"name": "小满"})
    inside = guest.post(f"/api/walls/{code}/devices", json=PHONE).json()
    assert inside["wall"]["show"] == "train"
    assert guest.post(f"/api/walls/{code}/show", json={"show": "heart"}).status_code == 404
    assert guest.get(f"/api/walls/{code}/devices/{a}/mine").status_code == 404
    assert bring(guest, code, a).status_code == 404
    changed = owner().post(f"/api/walls/{code}/show", json={"show": "heart"}).json()
    assert changed["show"] == "heart" and changed["arranging"] and not any(d["thing"] for d in changed["devices"])
    assert owner().post(f"/api/walls/{code}/show", json={"show": "x"}).status_code == 422


def test_the_next_screen_takes_over_when_the_opener_leaves(client, three):
    code, (a, b, _) = three
    client.delete(f"/api/walls/{code}/devices/{a}")
    assert walls.view(walls._walls[code])["host"] == b


def test_a_latecomer_joins_without_starting_over_and_can_still_choose(client, three):
    code, ids = three
    for device in ids:
        started = bring(client, code, device).json()
    late = client.post(f"/api/walls/{code}/devices", json=PHONE).json()
    assert not late["wall"]["arranging"] and late["wall"]["epoch"] == started["epoch"]
    assert [d["thing"] for d in late["wall"]["devices"]][-1] == "sprout"
    changed = bring(client, code, late["device_id"], done(client, "爬山")).json()
    assert changed["devices"][-1]["thing"] == "hike" and changed["epoch"] == started["epoch"]
    walls._walls[code].epoch = 0
    assert client.post(f"/api/walls/{code}/arranging", json={"on": False}).json()["epoch"] > 0


def test_not_everyone_has_to_tap(client, three):
    code, (a, b, c) = three
    bring(client, code, a)
    assert bring(client, code, b).json()["arranging"]
    client.delete(f"/api/walls/{code}/devices/{c}")  # 还没点的那块走了，剩下的就开始
    assert not walls._walls[code].arranging


def test_spinning_only_counts_at_the_table(client, three):
    code, ids = three
    client.post(f"/api/walls/{code}/spin", json={"by": 1})
    assert walls._walls[code].spins == []
    client.post(f"/api/walls/{code}/show", json={"show": "table"})
    client.post(f"/api/walls/{code}/arranging", json={"on": False})
    assert client.post(f"/api/walls/{code}/spin", json={"by": -2}).status_code == 204
    assert [s["by"] for s in walls._walls[code].spins] == [-2]
    assert client.post(f"/api/walls/{code}/spin", json={"by": 99}).status_code == 422


def test_strangers_do_not_see_open_walls(client, three, monkeypatch):
    monkeypatch.setenv("LIFELIST_LAN", "1")
    code, _ = three
    assert [w["code"] for w in owner().get("/api/walls/nearby").json()["walls"]] == [code]
    assert owner().get("/api/walls/nearby").json()["walls"][0]["mine"]
    guest = TestClient(app, client=("192.168.1.30", 5000))
    guest.post("/api/join", json={"name": "小满"})
    assert guest.get("/api/walls/nearby").json() == {"walls": []}
