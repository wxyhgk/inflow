"""两个人在一起、一家人：要本人答应，清单默认互相看得到，分开后留成回忆。"""

import time
from contextlib import closing

import pytest
from app import db
from app.services import bonds, people
from live import add, connect


@pytest.fixture
def pair(join):
    a, b = join("小满"), join("阿川")
    connect(a, b)
    bond = a.post("/api/bonds", json={"kind": "couple", "people": [b.id]}).json()
    assert bond["state"] == "waiting"
    return a, b, f"/api/bonds/{bond['id']}"


def mine(browser):
    return browser.get("/api/bonds").json()["bonds"]


def titles(browser, at=0):
    return [i["title"] for i in mine(browser)[at]["items"]]


def yes(browser, path):
    assert browser.post(f"{path}/answer", json={"accept": True}).status_code == 200


def test_being_together_needs_both_to_say_yes(pair):
    a, b, path = pair
    add(a, "一起看海")
    waiting = mine(b)[0]
    assert (waiting["state"], waiting["items"], waiting["people"][0]["user"]["display_name"]) == ("invited", [], "小满")
    add(b, "一起养猫")
    assert titles(a) == ["一起看海"]  # 对方答应之前也看不到对方的
    assert a.post(f"{path}/answer", json={"accept": True}).status_code == 409  # 不能替对方答应
    yes(b, path)
    assert [mine(x)[0]["state"] for x in (a, b)] == ["together", "together"]
    assert titles(a) == titles(b) == ["一起看海", "一起养猫"]


def test_saying_no_leaves_nothing_behind(pair):
    a, b, path = pair
    assert b.post(f"{path}/answer", json={"accept": False}).json() == {"bond": None}
    assert mine(a) == mine(b) == []


def test_lists_are_open_but_anything_can_be_hidden(pair):
    a, b, path = pair
    yes(b, path)
    secret, shared = add(a, "不想说的事"), add(a, "一起学游泳", done=True)
    a.patch(f"/api/items/{shared}", json={"note": "只写给自己的备注"})
    hide = f"{path}/items/{secret}/hidden"
    assert b.post(hide, json={"on": True}).status_code == 404  # 只能藏自己的
    a.post(hide, json={"on": True})
    assert titles(b) == ["一起学游泳"] and "只写给自己" not in b.get("/api/bonds").text
    assert [i["hidden"] for i in mine(a)[0]["items"]] == [True, False]
    assert b.get(f"/api/items/{shared}").status_code == 404  # 看得到，但不是自己的
    a.post(hide, json={"on": False})
    assert len(titles(b)) == 2


def test_parting_keeps_the_memories_for_both(pair):
    a, b, path = pair
    yes(b, path)
    one, _ = add(a, "一起看海"), add(b, "一起养猫")
    assert a.post(f"{path}/leave", json={}).json()["bond"]["state"] == "memory"
    time.sleep(0.005)
    add(a, "后来的事"), add(b, "后来的事")
    assert [mine(x)[0]["state"] for x in (a, b)] == ["memory", "memory"]
    assert titles(a) == titles(b) == ["一起看海", "一起养猫"]

    assert a.post(f"{path}/put-away", json={"on": True}).json()["put_away"]
    assert not mine(b)[0]["put_away"]  # 收起来只影响自己
    a.post(f"{path}/items/{one}/hidden", json={"on": True})
    assert titles(b) == ["一起养猫"]


def test_one_can_leave_and_hide_everything(pair):
    a, b, path = pair
    yes(b, path)
    add(a, "一起看海")
    a.post(f"{path}/leave", json={"hide_mine": True})
    assert titles(b) == []


def test_couples_must_already_know_each_other(client, join):
    a, b = join("小满"), join("阿川")
    ask = {"kind": "couple", "people": [b.id]}
    assert a.post("/api/bonds", json=ask).json()["detail"]["code"] == "not_connected"
    connect(a, b)
    assert a.post("/api/bonds", json=ask).status_code == 201
    assert b.post("/api/bonds", json={"kind": "couple", "people": [a.id]}).json()["detail"]["code"] == "already_in"
    assert a.post("/api/bonds", json={"kind": "couple", "people": [b.id, 1]}).status_code == 422
    assert a.post("/api/bonds", json={"kind": "couple", "people": [2]}).json()["detail"]["code"] == "real_people_only"
    assert len(mine(a)) == 1  # 没邀请成的不留空壳


def test_a_family_joins_together_and_one_can_leave(join, monkeypatch):
    mum, dad, kid = join("妈妈"), join("爸爸"), join("小宝")
    home = mum.post("/api/bonds", json={"kind": "family", "name": "我们家", "people": [dad.id, kid.id]}).json()
    path = f"/api/bonds/{home['id']}"
    yes(dad, path), yes(kid, path)
    add(dad, "全家去看雪")
    assert titles(kid) == ["全家去看雪"] and mine(kid)[0]["name"] == "我们家"

    kid.post(f"{path}/leave", json={})
    time.sleep(0.005)
    add(mum, "后来的事")
    assert titles(kid) == ["全家去看雪"]  # 离开以后的事不再看得到
    assert [mine(x)[0]["state"] for x in (mum, kid)] == ["together", "memory"]

    # 只剩一个人还在、又邀请了新人：撤回时不能带走别人的回忆
    dad.post(f"{path}/leave", json={})
    aunt = join("小姨")
    assert mum.post(f"{path}/invite", json={"person": aunt.id}).status_code == 201
    mum.post(f"{path}/leave", json={})
    assert titles(kid) == ["全家去看雪"]

    monkeypatch.setattr(people, "_seen", {})
    assert mum.post("/api/bonds", json={"kind": "family", "people": [dad.id]}).json()["detail"]["code"] == "not_connected"


def test_friends_follow_the_same_rules_as_a_family(join):
    a, b, c = join("小满"), join("阿川"), join("小木")
    made = a.post("/api/bonds", json={"kind": "friends", "people": [b.id]}).json()  # 在现场就能直接邀请
    path = f"/api/bonds/{made['id']}"
    assert (made["kind"], made["state"]) == ("friends", "waiting")
    yes(b, path)
    assert b.post(f"{path}/invite", json={"person": c.id}).status_code == 201
    yes(c, path)
    secret, _ = add(a, "不想说的事"), add(a, "一起学游泳")
    a.post(f"{path}/items/{secret}/hidden", json={"on": True})
    assert titles(b) == titles(c) == ["一起学游泳"]
    c.post(f"{path}/leave", json={})
    assert [mine(x)[0]["state"] for x in (a, b, c)] == ["together", "together", "memory"]
    too_many = {"kind": "friends", "people": list(range(100, 112))}
    assert a.post("/api/bonds", json=too_many).status_code == 422


@pytest.fixture
def between():
    def ask(*people):
        with closing(db.connect()) as conn:
            return bonds.between(conn, [p.id for p in people])

    return ask


def bond(kind, one, *others, agree=True):
    path = f"/api/bonds/{one.post('/api/bonds', json={'kind': kind, 'people': [o.id for o in others]}).json()['id']}"
    if agree:
        for other in others:
            yes(other, path)
    return path


def test_what_people_are_to_each_other(join, between):
    a, b, c, d = join("小满"), join("阿川"), join("小木"), join("路人")
    connect(a, b)
    assert (between(), between(a), between(a, a, a), between(a, b)) == (None, "self", "self", None)  # 只是认识不算
    waiting = bond("friends", a, b, agree=False)
    assert between(a, b) is None  # 对方还没答应
    yes(b, waiting)
    assert between(b, a, a) == "friends"
    bond("family", a, b)
    assert between(a, b) == "family"
    couple = bond("couple", a, b)
    assert between(a, b) == "couple"

    # 多了一个人：每两个人都要说过，取最远的那一种
    bond("friends", a, c)
    assert between(a, b, c) is None
    bond("friends", c, b)
    assert between(a, b, c) == "friends"
    bond("family", a, b, c)
    assert between(a, b, c) == "family"
    assert between(a, b, c, d) is None

    a.post(f"{couple}/leave", json={})
    assert between(a, b) == "family"  # 分开了就不算


def test_what_the_owner_said_comes_first(join, between, monkeypatch):
    a, b = join("小满"), join("阿川")
    bond("friends", a, b)
    asked = []
    monkeypatch.setattr(bonds.ties, "among", lambda conn, ids: asked.append(ids) or "family")
    assert between(b, a, a) == "family" and asked == [[a.id, b.id]]
    assert between(a, a) == "self"
    assert mine(a)[0]["kind"] == "friends"  # 只影响拼屏，不替他们打开清单


def test_deleting_everyone_removes_the_home(pair):
    a, b, path = pair
    yes(b, path)
    add(a, "一起看海")
    a.delete("/api/me")
    assert titles(b) == [] and mine(b)[0]["state"] == "memory"
    b.delete("/api/me")
    with closing(db.connect()) as conn:
        assert conn.execute("SELECT COUNT(*) FROM bonds").fetchone()[0] == 0


def test_outsiders_see_nothing(pair, join):
    _, _, path = pair
    other = join("路人")
    assert mine(other) == []
    assert other.post(f"{path}/leave", json={}).status_code == 404


def test_the_number_of_hidden_things_cannot_be_worked_out(pair):
    a, b, path = pair
    yes(b, path)
    add(a, "一起学游泳", done=True)
    secret = add(a, "不想说的事", done=True)
    a.post(f"{path}/items/{secret}/hidden", json={"on": True})
    a.get("/api/nearby")
    lamps = [p["lamps"] for p in b.get("/api/nearby").json()["people"] if p["user"]["id"] == a.id]
    assert lamps == [1]
    # 拼屏时谁都可能进来，藏起来的也不放上去
    wall = a.post("/api/walls", json={"name": "手机", "width": 390, "height": 844, "mm": 0.16}).json()["wall"]
    assert len(wall["lamps"]) == 1
