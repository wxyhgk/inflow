"""几块屏拼成一个世界。实时推送由 e2e/live/walls.py 用真实服务检查。"""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import walls

PHONE = {"name": "手机", "width": 390, "height": 844, "mm": 0.16}
MAC = {"name": "Mac", "width": 1440, "height": 900, "mm": 0.2}


@pytest.fixture(autouse=True)
def _empty(monkeypatch):
    monkeypatch.setattr(walls, "_walls", {})


@pytest.fixture
def wall(client):
    made = client.post("/api/walls", json=MAC)
    assert made.status_code == 201
    code, mac = made.json()["wall"]["code"], made.json()["device_id"]
    phone = client.post(f"/api/walls/{code}/devices", json=PHONE).json()["device_id"]
    return code, mac, phone


def names(answer):
    return [d["name"] for d in answer.json()["devices"]]


def test_screens_can_be_put_in_order(client, wall):
    code, mac, phone = wall
    path = f"/api/walls/{code}/devices/{phone}/move"
    assert names(client.post(path, json={"step": -1})) == ["手机", "Mac"]
    assert names(client.post(path, json={"step": -1})) == ["手机", "Mac"]  # 已经在最左边
    assert names(client.post(path, json={"step": 1})) == ["Mac", "手机"]


def test_size_and_height_can_be_adjusted_one_at_a_time(client, wall):
    code, mac, phone = wall
    changed = client.patch(f"/api/walls/{code}/devices/{phone}", json={"lift": 15}).json()["devices"][1]
    assert (changed["lift"], changed["mm"], changed["width"]) == (15, 0.16, 390)
    assert client.patch(f"/api/walls/{code}/devices/{phone}", json={"mm": 0}).status_code == 422


def test_only_pictures_are_shared_never_words(client):
    client.post("/api/items", json={"title": "绝不外传的一句话"})
    made = client.post("/api/walls", json=MAC)
    titles = [i["title"] for i in client.get("/api/items").json()["items"]]
    assert made.json()["wall"]["lamps"] and not any(t in made.text for t in titles)
    assert "user_id" not in made.text


def test_starting_begins_the_walk_from_the_start(client, wall):
    code = wall[0]
    walls._walls[code].epoch = 0
    started = client.post(f"/api/walls/{code}/arranging", json={"on": False}).json()
    assert not started["arranging"] and abs(started["epoch"] - walls.now()) < 2000


def test_a_ripple_is_scheduled_slightly_ahead(client, wall):
    code = wall[0]
    before = client.get("/api/walls/clock").json()["now"]
    assert client.post(f"/api/walls/{code}/ripple", json={"x": 120}).status_code == 204
    assert walls._walls[code].ripple["at"] >= before + walls.RIPPLE_AHEAD


def test_a_screen_that_stays_away_gives_up_its_place(client, wall):
    code, mac, phone = wall
    walls._walls[code].devices[1].gone -= walls.GRACE + 1
    assert names(client.post(f"/api/walls/{code}/arranging", json={"on": True})) == ["Mac"]


def test_the_wall_is_gone_when_everyone_left(client, wall):
    code, mac, phone = wall
    for device in (mac, phone):
        assert client.delete(f"/api/walls/{code}/devices/{device}").status_code == 204
    assert client.post(f"/api/walls/{code}/devices", json=PHONE).status_code == 404


def test_there_is_a_limit(client, wall):
    code = wall[0]
    answers = [client.post(f"/api/walls/{code}/devices", json=PHONE).status_code for _ in range(walls.MOST_DEVICES - 1)]
    assert answers == [201] * (walls.MOST_DEVICES - 2) + [409]


def test_outsiders_cannot_touch_a_wall_and_guests_cannot_move_others(client, wall, monkeypatch):
    monkeypatch.setenv("LIFELIST_LAN", "1")
    code, mac, phone = wall
    guest = TestClient(app, client=("192.168.1.30", 5000))
    assert guest.post(f"/api/walls/{code}/devices", json=PHONE).status_code == 401
    guest.post("/api/join", json={"name": "小满"})
    assert guest.post(f"/api/walls/{code}/ripple", json={"x": 1}).status_code == 404
    assert guest.post(f"/api/walls/{code}/devices", json=PHONE).status_code == 201
    assert guest.post(f"/api/walls/{code}/ripple", json={"x": 1}).status_code == 204
    assert guest.delete(f"/api/walls/{code}/devices/{mac}").status_code == 404


def test_reloading_keeps_the_place_even_if_the_old_page_closes_last(client, wall):
    code, mac, phone = wall
    for on in (True, True, False):  # 旧页面、新页面、旧页面断开
        walls.connected(1, code, phone, on)
    assert walls._walls[code].devices[1].gone is None
    walls.connected(1, code, phone, False)
    assert walls._walls[code].devices[1].gone is not None


def test_sensing_puts_screens_in_order_until_someone_moves_them(client, wall):
    code, mac, phone = wall
    path = f"/api/walls/{code}/devices"
    placed = client.post(f"{path}/{mac}/sensed", json={"to": phone, "dx": -200, "dy": 15}).json()["devices"]
    assert [(d["name"], d["lift"]) for d in placed] == [("手机", 15), ("Mac", 0)]
    version = walls._walls[code].version
    client.post(f"{path}/{mac}/sensed", json={"to": phone, "dx": -204, "dy": 15})
    assert walls._walls[code].version == version  # 没变化就不打扰

    assert names(client.post(f"{path}/{phone}/move", json={"step": 1})) == ["Mac", "手机"]
    assert walls._walls[code].links == {}
    client.post(f"/api/walls/{code}/arranging", json={"on": False})
    assert names(client.post(f"{path}/{mac}/sensed", json={"to": phone, "dx": -200})) == ["Mac", "手机"]


def test_sensing_checks_both_screens(client, wall):
    code, mac, _ = wall
    path = f"/api/walls/{code}/devices/{mac}/sensed"
    assert client.post(path, json={"to": "nobody", "dx": 1}).status_code == 404
    assert client.post(path, json={"to": mac, "dx": 1}).status_code == 404
    assert client.post(path.replace(mac, "nobody"), json={"to": mac, "dx": 1}).status_code == 404


def test_signals_reach_the_other_screens_only(client, wall):
    code, mac, phone = wall
    start, _ = walls.heard(code, phone, None)
    assert client.post(f"/api/walls/{code}/devices/{mac}/signal", json={"data": "暗号"}).status_code == 204
    assert walls.heard(code, phone, start) == (start + 1, [{"from": mac, "data": "暗号"}])
    assert walls.heard(code, mac, start)[1] == []
