"""首页的邻岛：普通连接只有名字和件数，在一起的才有类别，标题谁的都不给。"""

import json

from live import add, connect


def seen(browser):
    return browser.get("/api/neighbours").json()["neighbours"]


def test_a_connection_shows_only_name_and_count(join):
    a, b = join("小满"), join("阿川")
    add(b, "一个人去看海")
    assert seen(a) == []
    connect(a, b)
    [one] = seen(a)
    assert (one["name"], one["tie"], one["things"]) == ("阿川", "friend", None)
    assert isinstance(one["count"], int)
    assert "看海" not in json.dumps(one, ensure_ascii=False)


def test_together_shows_kinds_but_no_titles_and_not_what_is_hidden(join):
    a, b = join("小满"), join("阿川")
    connect(a, b)
    add(b, "一个人去看海")
    add(b, "学会弹吉他")
    bond = a.post("/api/bonds", json={"kind": "couple", "people": [b.id]}).json()["id"]
    assert [n["tie"] for n in seen(a)] == ["friend"]  # 答应之前还是普通连接
    b.post(f"/api/bonds/{bond}/answer", json={"accept": True})
    [one] = seen(a)
    assert (one["tie"], len(one["things"])) == ("couple", 2)
    assert "看海" not in json.dumps(one, ensure_ascii=False)
    b.post(f"/api/bonds/{bond}/items/{one['things'][0]['id']}/hidden", json={"on": True})
    assert len(seen(a)[0]["things"]) == 1
    a.post(f"/api/bonds/{bond}/leave", json={})
    assert seen(a)[0]["tie"] == "friend"


def test_friends_share_kinds_over_the_same_bridge_as_a_connection(join):
    a, b, c = join("小满"), join("阿川"), join("小木")
    connect(a, b)
    add(b, "一个人去看海")
    link = seen(a)[0]["tie_id"]
    bond = a.post("/api/bonds", json={"kind": "friends", "people": [b.id, c.id]}).json()["id"]
    for one in (b, c):
        one.post(f"/api/bonds/{bond}/answer", json={"accept": True})
    [one] = seen(a)  # 小木还没和我打过招呼，没有桥
    assert (one["name"], one["tie"], one["tie_id"], len(one["things"])) == ("阿川", "friend", link, 1)
