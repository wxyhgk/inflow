"""后台规定的关系：存在 JSON 里，只有主人能定，不让任何人看到别人的清单。"""

import json

import pytest
from fastapi.testclient import TestClient

from app import config, db
from app.main import app
from app.services import ties
from live import add


@pytest.fixture
def owner(client):
    return TestClient(app, client=("127.0.0.1", 5000))


def number(who):
    return who.get("/api/me").json()["id"]


def among(*ids):
    conn = db.connect()
    try:
        return ties.among(conn, list(ids))
    finally:
        conn.close()


def test_the_owner_says_who_is_what_and_it_is_kept_in_a_json_file(owner, join):
    a, b, c = (number(join(n)) for n in ("小满", "阿川", "小雨"))
    me = number(owner)
    assert [p["id"] for p in owner.get("/api/ties").json()["people"]] == [me, c, b, a]
    assert owner.post("/api/ties", json={"kind": "couple", "people": [b, a]}).status_code == 201
    owner.post("/api/ties", json={"kind": "friends", "people": [a, b, c, me]})
    assert (among(a, b), among(b, c), among(a, b, c), among(a), among(a, a)) == ("couple", "friends", "friends", None, None)
    kept = json.loads((config.db_path().parent / "ties.json").read_text())
    assert [(t["kind"], [p["name"] for p in t["people"]]) for t in kept][0] == ("couple", ["小满", "阿川"])


def test_saying_it_again_changes_it_and_it_can_be_taken_back(owner, join):
    a, b = number(join("小满")), number(join("阿川"))
    owner.post("/api/ties", json={"kind": "couple", "people": [a, b]})
    owner.post("/api/ties", json={"kind": "family", "people": [b, a, a]})
    [tie] = owner.get("/api/ties").json()["ties"]
    assert (tie["kind"], among(a, b)) == ("family", "family")
    assert owner.delete(f"/api/ties/{tie['id']}").status_code == 204
    assert owner.delete(f"/api/ties/{tie['id']}").status_code == 404
    assert among(a, b) is None


def test_bad_choices(owner, join):
    a, b, c = (number(join(n)) for n in ("小满", "阿川", "小雨"))
    for people, status in (([a], 422), ([a, a], 422), ([a, b, c], 422), ([a, 99999], 404)):
        assert owner.post("/api/ties", json={"kind": "couple", "people": people}).status_code == status
    assert owner.get("/api/ties").json()["ties"] == []


def test_only_the_owner(join):
    guest = join("小满")
    assert guest.get("/api/ties").status_code == 403
    assert guest.post("/api/ties", json={"kind": "couple", "people": [1, 2]}).status_code == 403
    assert guest.delete("/api/ties/1").status_code == 403


def test_it_never_opens_a_list(owner, join):
    a, b = join("小满"), join("阿川")
    add(a, "跑完十公里", done=True)
    owner.post("/api/ties", json={"kind": "couple", "people": [number(a), number(b)]})
    assert b.get("/api/bonds").json() == {"bonds": []}
    assert "十公里" not in owner.get("/api/ties").text


def test_people_who_left_and_reused_numbers_do_not_count(owner, join):
    a, b = number(join("小满")), number(join("阿川"))
    owner.post("/api/ties", json={"kind": "couple", "people": [a, b]})
    owner.post("/api/demo/reset")  # 编号从头用
    c, d = number(join("小雨")), number(join("阿木"))
    assert {a, b} == {c, d}
    assert among(c, d) is None and owner.get("/api/ties").json()["ties"] == []
