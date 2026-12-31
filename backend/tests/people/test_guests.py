"""现场的真人：输入名字加入，各看各的，互相能看见，只能由本人回应。"""

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app
from app.services import people
from live import add, connect

def test_a_stranger_must_give_a_name_first(client, join):
    stranger = TestClient(app, client=("192.168.1.9", 5000))
    assert stranger.get("/api/items").json()["detail"]["code"] == "join_first"
    assert stranger.get("/api/events").status_code == 401
    assert stranger.get("/api/join").json()["notice"]
    assert stranger.post("/api/join", json={"name": "  "}).status_code == 422


def test_everyone_has_their_own_list(join):
    a, b = join("小满"), join("阿川")
    mine = add(a, "跑完十公里")
    assert [i["title"] for i in a.get("/api/items").json()["items"]] == ["跑完十公里"]
    assert b.get("/api/items").json()["items"] == []
    assert b.get(f"/api/items/{mine}").status_code == 404
    assert a.get("/api/me").json()["display_name"] == "小满"


def test_the_app_can_use_a_header_instead_of_a_cookie(join):
    a = join("小满")
    phone = TestClient(app, client=("192.168.1.21", 5000))
    assert phone.get("/api/me", headers={"X-LifeList-Person": a.token}).json()["id"] == a.id


def test_a_dead_token_never_becomes_the_owner(client):
    assert client.get("/api/me", headers={"X-LifeList-Person": "没有这个人".encode().hex()}).status_code == 401


def test_nearby_shows_names_and_lamps_but_not_what_was_written(join):
    a, b = join("小满"), join("阿川")
    add(a, "想去看海")
    add(b, "想去看海")
    add(b, "跑完十公里", done=True)
    seen = a.get("/api/nearby")
    assert [(p["user"]["display_name"], p["lamps"]) for p in seen.json()["people"]] == [("阿川", 1)]
    assert seen.json()["same_wish"] == 1
    assert "看海" not in seen.text and "十公里" not in seen.text


def test_people_who_left_the_room_disappear(join, monkeypatch):
    a, b = join("小满"), join("阿川")
    people._seen[b.id] -= people.HERE + 1
    assert a.get("/api/nearby").json()["people"] == []


def test_only_the_person_asked_can_say_yes(join):
    a, b, c = join("小满"), join("阿川"), join("路人")
    link = a.post(f"/api/nearby/{b.id}/hello", json={"message": "一起去看海吗"}).json()
    assert link["real"] and not link["incoming"] and link["activity"] is None
    for who, verb, code in ((a, "respond", 403), (a, "simulate-response", 403), (c, "respond", 404)):
        assert who.post(f"/api/connections/{link['id']}/{verb}", json={"accept": True}).status_code == code
    assert b.get("/api/connections").json()["connections"][0]["incoming"]
    assert b.post(f"/api/connections/{link['id']}/respond", json={"accept": True}).json()["status"] == "accepted"


def test_real_people_write_their_own_letters(join):
    a, b = join("小满"), join("阿川")
    link = connect(a, b)
    assert a.post(f"/api/connections/{link}/messages", json={"body": "嗨"}).json()["simulated_reply"] is None
    b.post(f"/api/connections/{link}/messages", json={"body": "你好呀"})
    letters = a.get(f"/api/connections/{link}/messages").json()["messages"]
    assert [(m["body"], m["mine"], m["simulated"]) for m in letters] == [("嗨", True, False), ("你好呀", False, False)]


def test_a_deep_link_waits_for_both_answers(join):
    a, b = join("小满"), join("阿川")
    link = connect(a, b)
    deep = b.post(f"/api/connections/{link}/deep-link").json()  # 被打招呼的人也能邀请
    path = f"/api/deep-links/{deep['id']}"
    assert not deep["simulated"]
    assert b.post(f"{path}/respond", json={"accept": True}).status_code == 403
    assert a.post(f"{path}/simulate-response", json={"accept": True}).status_code == 403
    assert a.post(f"{path}/respond", json={"accept": True}).json()["status"] == "active"

    first = a.post(f"{path}/answers", json={"answer": "只有我知道"})
    assert first.json()["layer"] == 1 and first.json()["layers"][0]["their_answer"] is None
    assert a.post(f"{path}/answers", json={"answer": "再答一次"}).status_code == 409
    assert "只有我知道" not in b.get(f"/api/connections/{link}/deep-link").text
    second = b.post(f"{path}/answers", json={"answer": "我也是"}).json()
    assert second["layer"] == 2 and second["layers"][0]["their_answer"] == "只有我知道"


def test_nobody_can_greet_a_fictional_person_or_themselves(join):
    a = join("小满")
    assert a.post("/api/nearby/2/hello", json={}).status_code == 404
    assert a.post(f"/api/nearby/{a.id}/hello", json={}).status_code == 404


def test_leaving_takes_everything_along(join):
    a, b = join("小满"), join("阿川")
    add(a, "想去看海")
    connect(a, b)
    assert a.delete("/api/me").status_code == 204
    assert b.get("/api/connections").json()["connections"] == []
    conn = db.connect()
    assert conn.execute("SELECT COUNT(*) FROM items WHERE user_id = ?", (a.id,)).fetchone()[0] == 0
    conn.close()


def test_guests_cannot_reset_the_demo_and_the_owner_cannot_be_deleted(client, join):
    assert join("小满").post("/api/demo/reset").status_code == 403
    owner = TestClient(app, client=("127.0.0.1", 5000))
    assert owner.delete("/api/me").status_code == 403


def test_a_guest_and_the_owner_talk_as_two_real_people(client, join):
    guest, owner = join("小满"), TestClient(app, client=("127.0.0.1", 5000))
    owner.id = owner.get("/api/me").json()["id"]
    assert owner.get("/api/me").json()["owner"] and not guest.get("/api/me").json()["owner"]
    link = connect(owner, guest)
    assert guest.post(f"/api/connections/{link}/messages", json={"body": "嗨"}).json()["simulated_reply"] is None
    deep = guest.post(f"/api/connections/{link}/deep-link").json()
    assert not deep["simulated"]
    assert owner.post(f"/api/deep-links/{deep['id']}/respond", json={"accept": True}).json()["status"] == "active"
    assert guest.post(f"/api/deep-links/{deep['id']}/answers", json={"answer": "先答"}).json()["layer"] == 1
