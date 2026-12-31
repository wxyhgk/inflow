"""交换名片：两边都点了才看得到，随时能收回，不留下痕迹。"""

import json
import logging
import stat
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from app import config, db
from app.main import app
from app.services import people
from live import connect

SECRET = "微信 xiaoman_88"


@pytest.fixture
def owner(client):
    who = TestClient(app, client=("127.0.0.1", 5000))
    who.id = who.get("/api/me").json()["id"]
    return who


def offer(a, b, text=None):
    return a.post(f"/api/cards/{b.id}", json={} if text is None else {"text": text})


def state(a, b):
    """在 a 那边，和 b 是什么样子。"""
    return next((p for p in a.get("/api/cards").json()["people"] if p["user"]["id"] == b.id), None)


def book():
    return config.db_path().parent / "cards.json"


def version():
    conn = db.connect()
    try:
        return conn.execute("PRAGMA application_id").fetchone()[0]
    finally:
        conn.close()


def test_nobody_sees_anything_until_both_have_tapped(join):
    a, b, c = join("小满"), join("阿川"), join("小雨")
    assert a.get("/api/cards").json()["mine"]["text"] is None
    assert offer(a, b, SECRET).json()["state"] == "waiting"
    assert state(b, a)["state"] == "asking"
    assert "xiaoman" not in b.get("/api/cards").text and "text" not in state(b, a)

    done = offer(b, a, "电话 138 0013 8000").json()
    assert (done["state"], done["text"], done["told"]) == ("swapped", SECRET, False)
    assert state(a, b)["text"] == "电话 138 0013 8000"
    assert c.get("/api/cards").json()["people"] == []

    # 改了，对方看到新的
    a.put("/api/cards/mine", json={"text": "  换号了\n xm_2027 "})
    assert state(b, a)["text"] == "换号了 xm_2027"


def test_taking_back_hides_both_and_it_can_be_done_again(join):
    a, b = join("小满"), join("阿川")
    offer(a, b, SECRET), offer(b, a, "")
    assert a.delete(f"/api/cards/{b.id}").status_code == 204
    assert state(a, b) is None and state(b, a) is None
    assert "xiaoman" not in b.get("/api/cards").text
    assert a.delete(f"/api/cards/{b.id}").status_code == 404
    assert offer(b, a).json()["state"] == "waiting"
    assert offer(a, b).json()["state"] == "swapped"


def test_no_thanks_and_no_nagging(join):
    a, b = join("小满"), join("阿川")
    offer(a, b)
    at = state(b, a)["at"]
    assert not state(b, a)["told"]
    assert b.post(f"/api/cards/{a.id}/told").status_code == 204
    offer(a, b)  # 又点一次，还是同一次
    assert (state(b, a)["told"], state(b, a)["at"]) == (True, at)
    a.delete(f"/api/cards/{b.id}"), offer(a, b)  # 收回再问，看得到，但不再弹
    assert (state(b, a)["state"], state(b, a)["told"]) == ("asking", True)

    assert a.post(f"/api/cards/{b.id}/refuse").status_code == 404  # 自己发起的，不能替对方说
    assert b.post(f"/api/cards/{a.id}/refuse").status_code == 204
    assert state(b, a) is None and state(a, b)["state"] == "declined"
    assert offer(a, b).json()["state"] == "declined" and state(b, a) is None
    assert a.delete(f"/api/cards/{b.id}").status_code == 404
    # 说不用了的人可以改主意，这回要对方答应
    assert offer(b, a).json()["state"] == "waiting"
    assert not state(a, b)["told"]


def test_only_real_people_who_are_here_or_known(owner, join):
    a, b, c = join("小满"), join("阿川"), join("小雨")
    connect(a, b)
    people._seen.clear()
    unknown = a.post("/api/cards/99999", json={"text": SECRET})
    assert unknown.status_code == 404
    for other in (a.id, 2, c.id):  # 自己、虚构人物、不在场也不认识的人，回答一模一样
        found = a.post(f"/api/cards/{other}", json={"text": SECRET})
        assert (found.status_code, found.text) == (404, unknown.text)
    assert a.get("/api/cards").json()["mine"]["text"] is None  # 没问成，也没有留下那句话
    people._seen.clear()
    assert offer(a, b).status_code == 200  # 认识的人不在场也行
    people.here(c.id)
    assert offer(a, c).status_code == 200
    people._seen.clear()
    assert offer(c, a).json()["state"] == "swapped"  # 他先问的，走开了也能答应
    owner.get("/api/cards")
    assert offer(a, owner).status_code == 200
    assert offer(owner, a).json()["state"] == "swapped"
    assert TestClient(app, client=("192.168.1.9", 1)).get("/api/cards").status_code == 401


def test_the_words_are_short(join):
    a, b = join("小满"), join("阿川")
    assert offer(a, b, "字" * 81).status_code == 422
    assert a.put("/api/cards/mine", json={"text": "字" * 81}).status_code == 422
    assert a.put("/api/cards/mine", json={"text": "字" * 80}).status_code == 200


def test_leaving_wipes_it_from_the_file(join):
    a, b, c = join("小满"), join("阿川"), join("小雨")
    offer(a, b, SECRET), offer(b, a, "阿川的"), offer(c, b, "小雨的")
    assert stat.S_IMODE(book().stat().st_mode) == 0o600
    assert "xiaoman" in book().read_text()
    a.delete("/api/me")
    assert "xiaoman" not in book().read_text()
    assert [p["user"]["id"] for p in b.get("/api/cards").json()["people"]] == [c.id]


def test_a_reset_starts_over_even_for_the_owner_and_reused_numbers(owner, join):
    a = join("小满")
    offer(owner, a, "主人的微信"), offer(a, owner, SECRET)
    kept = book().read_text()
    owner.post("/api/demo/reset")
    assert not book().exists()
    assert owner.get("/api/cards").json()["mine"]["text"] is None
    # 就算文件被放了回来，同一个编号的新人也不会认领旧的
    book().write_text(kept)
    b = join("小雨")
    assert b.id == a.id
    assert b.get("/api/cards").json()["mine"]["text"] is None
    assert b.get("/api/cards").json()["people"] == []
    assert "xiaoman" not in book().read_text()


def test_everyone_at_once(join):
    crowd = [join(f"人{i}") for i in range(6)]
    pairs = [(a, b) for a in crowd for b in crowd if a is not b]
    with ThreadPoolExecutor(8) as pool:
        assert {r.status_code for r in pool.map(lambda p: offer(*p, f"我是{p[0].id}"), pairs)} == {200}
    for a in crowd:
        got = a.get("/api/cards").json()["people"]
        assert {(p["state"], p["text"]) for p in got} == {("swapped", f"我是{b.id}") for b in crowd if b is not a}
    assert len(json.loads(book().read_text())["swaps"]) == 15


def test_other_pages_hear_about_it_but_never_the_words(owner, join, caplog):
    caplog.set_level(logging.DEBUG)
    a, b = join("小满"), join("阿川")
    connect(a, b)
    before = version()
    offer(a, b, SECRET)
    assert version() != before
    offer(b, a, "不行" * 50), offer(b, a, "阿川的电话")
    before = version()
    b.post(f"/api/cards/{a.id}/told")
    assert version() == before
    for path in ("ties", "door", "nearby", "connections", "neighbours", "bonds", "device"):
        assert "xiaoman" not in owner.get(f"/api/{path}").text + b.get(f"/api/{path}").text
    assert "xiaoman" not in caplog.text and "阿川的电话" not in caplog.text
    assert b"xiaoman" not in config.db_path().read_bytes()
