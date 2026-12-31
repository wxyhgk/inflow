"""三个演示链接：打开就领到人、自动拼上；不碰任何人原来的身份。"""

import pytest
from app import db
from app.main import app
from app.services import shows, walls
from fastapi.testclient import TestClient

PHONE = {"name": "手机", "width": 390, "height": 844, "mm": 0.16}


@pytest.fixture(autouse=True)
def _empty(monkeypatch):
    monkeypatch.setattr(walls, "_walls", {})
    monkeypatch.setattr(shows, "_passes", {})
    monkeypatch.setattr(shows, "_codes", {})
    monkeypatch.setenv("LIFELIST_LAN", "1")


@pytest.fixture
def phone(client):
    """没加入过的手机。"""
    return TestClient(app, client=("192.168.1.30", 5000))


def enter(who, kind="couple", **more):
    answer = who.post(f"/api/shows/{kind}/enter", json={**PHONE, **more})
    assert answer.status_code == 201, answer.text
    return answer.json()


@pytest.mark.parametrize("kind, show", [("couple", "heart"), ("family", "table"), ("friends", "ring")])
def test_opening_the_link_is_enough(phone, kind, show):
    one = enter(phone, kind)
    assert one["wall"]["show"] == show and not one["wall"]["arranging"], "一个人也先演起来"
    two = enter(phone, kind)
    assert one["name"] != two["name"] and two["wall"]["code"] == one["wall"]["code"]
    assert [(d["col"], d["row"]) for d in two["wall"]["devices"]] == [(0, 0), (1, 0)]
    assert all(d["thing"] for d in two["wall"]["devices"]) and two["wall"]["epoch"] > walls.now()


def test_everyone_gets_a_different_person_then_it_becomes_another_screen(phone):
    cast = [name for name, _ in shows.CASTS["family"][1]]
    got = [enter(phone, "family") for _ in range(5)]
    assert [g["name"] for g in got] == [*cast, cast[0]]
    last = got[-1]["wall"]["devices"]
    assert last[-1]["who"] == last[0]["who"] and last[-1]["thing"] != last[0]["thing"]


def test_reloading_is_the_same_person_in_the_same_place(phone):
    one, two = enter(phone), enter(phone)
    again = enter(phone, key=one["key"], was=one["device_id"])
    assert (again["key"], again["name"], again["device_id"]) == (one["key"], one["name"], one["device_id"])
    assert again["wall"]["epoch"] == two["wall"]["epoch"], "刷新不会让大家重来"


def test_the_place_is_free_again_after_someone_leaves(phone):
    one, two = enter(phone), enter(phone)
    code = one["wall"]["code"]
    base = f"/api/shows/pass/{one['key']}/walls/{code}/devices/{one['device_id']}"
    assert phone.delete(base).status_code == 204
    assert enter(phone)["name"] == one["name"]
    for device in walls._walls[code].devices:
        device.gone = walls.time.monotonic() - walls.GRACE - 1
    assert enter(phone)["wall"]["code"] != code, "都走了就换一面新的"


def test_a_pass_only_works_on_its_own_wall(phone):
    owner = TestClient(app, client=("127.0.0.1", 5000))
    private = owner.post("/api/walls", json=PHONE).json()
    one, two = enter(phone), enter(phone)
    base, code = f"/api/shows/pass/{one['key']}/walls", one["wall"]["code"]
    assert phone.post(f"{base}/{code}/devices/{one['device_id']}/beside", json={"to": two["device_id"], "side": "up"}).status_code == 200
    assert phone.post(f"{base}/{private['wall']['code']}/ripple", json={"x": 1}).status_code == 404
    assert phone.post(base, json=PHONE).status_code == 404
    assert phone.get(f"{base}/nearby").status_code == 404
    assert phone.post(f"/api/shows/pass/nobody/walls/{code}/ripple", json={"x": 1}).status_code == 404
    assert phone.delete(f"{base}/{code}/devices/{two['device_id']}").status_code == 404, "不能替别人离开"


def test_nobody_real_is_touched(phone):
    owner = TestClient(app, client=("127.0.0.1", 5000))
    before = owner.get("/api/me").json()
    conn = db.connect()
    count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    answer = owner.post("/api/shows/couple/enter", json=PHONE)
    assert "set-cookie" not in answer.headers
    enter(phone)
    assert owner.get("/api/me").json() == before
    assert phone.get("/api/me").status_code == 401, "没加入的还是没加入"
    assert conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == count
    conn.close()
    assert owner.get("/api/walls/nearby").json() == {"walls": []}


def test_someone_who_joined_brings_their_own_things(phone):
    """加入过的人是他本人，带自己的爱好；两个人带的不一样，别人只看得到是哪一类。"""

    def person(name, *titles):
        client = TestClient(app, client=("192.168.1.31", 5000))
        assert client.post("/api/join", json={"name": name}).status_code == 201
        for title in titles:
            made = client.post("/api/items", json={"title": title, "status": "done"})
            assert made.status_code == 201, made.text
        return client

    ski, cook = person("小雪", "学会滑雪", "第一次弹吉他"), person("小厨", "做了一桌菜")
    one, two = enter(ski), enter(cook)
    assert (one["name"], one["real"], two["name"]) == ("小雪", True, "小厨")
    assert [d["thing"] for d in two["wall"]["devices"]] == ["music", "cook"]
    assert "小雪" not in str(two["wall"]) and "滑雪" not in str(two["wall"])
    again = enter(ski)
    assert again["wall"]["devices"][-1]["thing"] == "ski", "同一个人的第二块屏带另一件"
    assert ski.get("/api/walls/nearby").json() == {"walls": []}
    nobody = enter(phone)
    assert nobody["real"] is False and nobody["name"] == shows.CASTS["couple"][1][0][0]


def test_only_the_three_links_exist(phone):
    assert phone.post("/api/shows/boss/enter", json=PHONE).status_code == 422
