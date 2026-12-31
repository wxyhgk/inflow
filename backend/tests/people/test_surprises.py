"""惊喜：谁都不知道里面是什么，拆开才看到；藏起来的事不会出现。"""

import pytest
from live import add, connect


@pytest.fixture
def home(join):
    a, b = join("小满"), join("阿川")
    connect(a, b)
    bond = a.post("/api/bonds", json={"kind": "couple", "people": [b.id]}).json()["id"]
    b.post(f"/api/bonds/{bond}/answer", json={"accept": True})
    return a, b, f"/api/bonds/{bond}"


def titles(surprise):
    return [m["title"] for m in surprise["inside"]["made_of"]]


def test_neither_knows_until_each_opens_it(home):
    a, b, path = home
    add(a, "学会游泳"), add(a, "写一封信"), add(b, "夏天学游泳")
    made = a.post(f"{path}/surprises").json()
    assert made["inside"] is None and made["made_by"]["display_name"] == "小满"
    assert "游泳" not in b.get(f"{path}/surprises").text

    opened = b.post(f"{path}/surprises/{made['id']}/open").json()
    assert titles(opened) == ["学会游泳", "夏天学游泳"]  # 先挑两个人都有的那一类
    assert opened["opened_by"] == [b.id]
    assert a.get(f"{path}/surprises").json()["surprises"][0]["inside"] is None  # 包的人也要自己拆
    same = a.post(f"{path}/surprises/{made['id']}/open").json()["inside"]
    assert same == opened["inside"]


def test_hidden_things_never_end_up_inside(home):
    a, b, path = home
    secret = add(a, "不想说的事")
    a.post(f"{path}/items/{secret}/hidden", json={"on": True})
    assert a.post(f"{path}/surprises").json()["detail"]["code"] == "nothing_yet"
    seen = add(b, "一起看海")
    made = a.post(f"{path}/surprises").json()["id"]
    assert titles(a.post(f"{path}/surprises/{made}/open").json()) == ["一起看海"]
    b.post(f"{path}/items/{seen}/hidden", json={"on": True})
    assert "看海" not in a.get(f"{path}/surprises").text


def test_one_at_a_time_and_only_together(home, join):
    a, b, path = home
    add(a, "一起看海")
    made = a.post(f"{path}/surprises").json()["id"]
    assert a.post(f"{path}/surprises").json()["detail"]["code"] == "still_wrapped"
    assert join("路人").post(f"{path}/surprises/{made}/open").status_code == 404
    b.post(f"{path}/surprises/{made}/open")
    b.post(f"{path}/leave", json={})
    assert a.post(f"{path}/surprises").json()["detail"]["code"] == "not_together"
    assert titles(a.post(f"{path}/surprises/{made}/open").json()) == ["一起看海"]  # 没拆的留着也能拆
