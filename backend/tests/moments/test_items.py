import pytest
from fastapi import HTTPException

from app.services import items

ME, OTHER = 1, 2
TODAY = "2026-12-30"


def create(client, **body):
    r = client.post("/api/items", json={"title": "学会拉花", **body})
    assert r.status_code == 201, r.text
    return r.json()


def test_list_filters_and_summary(client):
    full = client.get("/api/items").json()
    done = client.get("/api/items", params={"status": "done"}).json()
    open_2026 = client.get("/api/items", params={"status": "open", "year": 2026}).json()

    assert full["summary"]["done"] == len(done["items"])
    assert full["summary"]["done"] + full["summary"]["open"] == len(full["items"])
    assert {i["status"] for i in done["items"]} == {"done"}
    assert {(i["status"], i["target_year"]) for i in open_2026["items"]} == {("open", 2026)}
    assert done["summary"] == full["summary"]  # 汇总不受筛选影响
    assert client.get("/api/items", params={"status": "later"}).status_code == 422


def test_a_new_year_starts_from_what_last_year_left(client, monkeypatch):
    before = client.get("/api/items/regrets").json()
    monkeypatch.setenv("LIFELIST_TODAY", "2027-01-01")
    after = client.get("/api/items/regrets").json()
    assert (after["year"], after["from_year"]) == (2027, 2026)
    assert after["items"] == before["items"] != []

    # 新的一年写下第一件遗憾，就换成今年的
    new = client.post("/api/items", json={"title": "没去成的那场音乐会", "regret_level": 1}).json()
    now = client.get("/api/items/regrets").json()
    assert now["from_year"] == 2027 and [i["id"] for i in now["items"]] == [new["id"]]

    # 更早的不翻出来
    monkeypatch.setenv("LIFELIST_TODAY", "2029-01-01")
    assert client.get("/api/items/regrets").json() == {"year": 2029, "from_year": 2029, "items": []}


def test_regrets_are_this_year_open_and_sorted(client):
    create(client, title="去年的遗憾", regret_level=3, target_year=2025)
    create(client, title="今年但不遗憾", regret_level=0)
    data = client.get("/api/items/regrets").json()

    levels = [i["regret_level"] for i in data["items"]]
    assert data["year"] == 2026
    assert data["items"][0]["title"] == "和爸爸一起看一次山顶日出"
    assert levels == sorted(levels, reverse=True) and min(levels) >= 1
    assert "去年的遗憾" not in [i["title"] for i in data["items"]]
    assert len(levels) == client.get("/api/items").json()["summary"]["regrets_this_year"]


def test_create_defaults_and_trims(client):
    item = create(client, title="  学会拉花  ", activity_key="learn_swim")
    assert (item["title"], item["status"], item["target_year"]) == ("学会拉花", "open", 2026)
    assert (item["activity_label"], item["exploration"], item["completed_on"]) == ("学会游泳", None, None)


def test_done_and_reopen_keep_date_and_regret_consistent(client):
    item = create(client, regret_level=2)
    url = f"/api/items/{item['id']}"

    done = client.patch(url, json={"status": "done", "regret_level": 3}).json()
    assert (done["completed_on"], done["regret_level"]) == (TODAY, 0)
    assert client.patch(url, json={"regret_level": 2}).json()["regret_level"] == 0

    reopened = client.patch(url, json={"status": "open", "regret_level": 1}).json()
    assert (reopened["completed_on"], reopened["regret_level"]) == (None, 1)

    born_done = create(client, status="done", regret_level=3)
    assert (born_done["completed_on"], born_done["regret_level"]) == (TODAY, 0)


def test_editing_a_done_item_keeps_its_completion_date(client):
    old = next(
        i for i in client.get("/api/items?status=done").json()["items"] if i["completed_on"] != TODAY
    )
    edited = client.patch(f"/api/items/{old['id']}", json={"note": "补一句", "status": "done"}).json()
    assert (edited["note"], edited["completed_on"]) == ("补一句", old["completed_on"])


def test_patch_distinguishes_null_from_missing(client):
    item = create(client, note="原来的备注", activity_key="learn_swim")
    url = f"/api/items/{item['id']}"

    assert client.patch(url, json={"title": "新标题"}).json()["activity_key"] == "learn_swim"
    cleared = client.patch(url, json={"activity_key": None}).json()
    assert (cleared["activity_key"], cleared["activity_label"]) == (None, None)
    assert (cleared["title"], cleared["note"]) == ("新标题", "原来的备注")
    assert client.patch(url, json={}).json() == cleared
    for field in ("title", "note", "status", "regret_level", "target_year"):
        assert client.patch(url, json={field: None}).status_code == 422, field


@pytest.mark.parametrize(
    "body",
    [
        {"title": " 　\n"},
        {"title": "长" * 81},
        {"note": "长" * 1001},
        {"regret_level": 4},
        {"status": "later"},
        {"activity_key": "fly_to_moon"},
        {"user_id": 2},
        {"completed_on": "2020-01-01"},
    ],
)
def test_invalid_input_is_rejected_and_not_saved(client, body):
    item = create(client)
    url = f"/api/items/{item['id']}"
    assert client.patch(url, json=body).status_code == 422
    assert client.post("/api/items", json={"title": "学会拉花", **body}).status_code == 422
    assert item in client.get("/api/items").json()["items"]


def test_service_refuses_fields_outside_the_contract(conn):
    item = items.create_item(conn, ME, "学会拉花")
    with pytest.raises(HTTPException) as e:
        items.update_item(conn, ME, item["id"], {"user_id": OTHER})
    assert e.value.status_code == 422


def test_other_peoples_items_are_not_found(conn, client):
    theirs = items.create_item(conn, OTHER, "周屿的事")
    conn.commit()
    url = f"/api/items/{theirs['id']}"
    assert client.patch(url, json={"title": "改掉"}).status_code == 404
    assert client.delete(url).status_code == 404
    assert client.delete("/api/items/99999").json()["detail"]["code"] == "not_found"
    assert items.get_item(conn, OTHER, theirs["id"])["title"] == "周屿的事"
    assert theirs["id"] not in [i["id"] for i in client.get("/api/items").json()["items"]]


def test_delete_removes_item_and_its_exploration(client):
    item = create(client, regret_level=1)
    e = client.post("/api/explorations", json={"item_id": item["id"]}).json()
    r = client.delete(f"/api/items/{item['id']}")
    assert (r.status_code, r.content) == (204, b"")
    assert client.get(f"/api/explorations/{e['id']}").status_code == 404


@pytest.mark.parametrize("change", [{"status": "done"}, {"activity_key": None}, {"activity_key": "solo_trip"}])
def test_finishing_or_changing_the_activity_stops_matching(client, change):
    item = client.get("/api/items/regrets").json()["items"][0]
    eid = client.post("/api/explorations", json={"item_id": item["id"]}).json()["id"]
    for _ in range(3):
        client.post(f"/api/explorations/{eid}/answers", json={"answer": "爸爸在旁边，很安心"})
    client.post(f"/api/explorations/{eid}/confirm", json={"need_key": "companionship"})
    profile = {"exploration_id": eid, "share_note": "", "active": True}
    assert client.put("/api/matches/profile", json=profile).status_code == 200
    assert client.get(f"/api/matches?exploration_id={eid}").json()["matches"]

    # 只改备注不影响匹配
    client.patch(f"/api/items/{item['id']}", json={"note": "改个备注"})
    assert client.get(f"/api/matches?exploration_id={eid}").json()["matches"]

    client.patch(f"/api/items/{item['id']}", json=change)
    assert client.get(f"/api/matches?exploration_id={eid}").json()["matches"] == []
    assert not any(p["active"] for p in client.get("/api/matches/profiles").json()["profiles"])
    if change == {"status": "done"}:
        again = client.put("/api/matches/profile", json=profile)
        assert (again.status_code, again.json()["detail"]["code"]) == (409, "item_done")
