"""锁住 docs/CONTRACT.md §6：后端测试和演示都依赖这些结论。"""

import json
from datetime import date

import pytest

from app import catalog, db, seed

YEAR = 2026  # conftest 固定为 2026-12-30
NAMES = {1: "林晚", 2: "周屿", 3: "沈禾", 4: "陈默", 5: "许知夏", 6: "顾遥", 7: "唐一苇", 8: "江念"}
TABLES = [
    "users", "items", "explorations", "exploration_answers", "match_profiles", "connections", "messages",
    "deep_links", "deep_link_answers", "persona_consents", "twin_messages", "device_state", "device_events",
]


def all_rows(conn, sql, *args):
    return [dict(r) for r in conn.execute(sql, args)]


def dump(conn):
    return {t: all_rows(conn, f"SELECT * FROM {t} ORDER BY 1") for t in TABLES}


def active_user_ids(conn, activity, need):
    return [
        r["user_id"]
        for r in conn.execute(
            "SELECT user_id FROM match_profiles WHERE activity_key = ? AND need_key = ? AND active = 1 ORDER BY user_id",
            (activity, need),
        )
    ]


def consent(conn, user_id):
    found = conn.execute("SELECT * FROM persona_consents WHERE user_id = ?", (user_id,)).fetchone()
    return dict(found) if found else None


def test_people_are_fixed_and_fictional(conn):
    users = {u["id"]: u for u in all_rows(conn, "SELECT * FROM users")}
    assert {i: users[i]["display_name"] for i in NAMES} == NAMES
    assert [i for i, u in users.items() if u["is_me"]] == [1]
    assert users[1]["city"] == "杭州"
    for u in users.values():
        assert u["is_fictional"] == 1
        assert "虚构人物" in u["bio"]


def test_lin_wan_list(conn):
    items = all_rows(conn, "SELECT * FROM items WHERE user_id = 1")
    assert sum(i["status"] == "done" for i in items) >= 4
    assert sum(i["status"] == "open" for i in items) >= 5

    regrets = [i for i in items if i["status"] == "open" and i["target_year"] == YEAR and i["regret_level"] >= 1]
    assert [(i["title"], i["activity_key"]) for i in regrets if i["regret_level"] == 3] == [
        ("和爸爸一起看一次山顶日出", "sunrise_hike")
    ]
    assert {"write_story", "solo_trip"} <= {i["activity_key"] for i in regrets}


def test_lin_wan_starts_without_any_progress(conn):
    for table, column in [
        ("explorations", "user_id"), ("match_profiles", "user_id"), ("persona_consents", "user_id"),
        ("connections", "requester_id"), ("connections", "target_id"), ("twin_messages", "viewer_id"),
    ]:
        assert all_rows(conn, f"SELECT * FROM {table} WHERE {column} = 1") == [], table


def test_match_groups(conn):
    # 陈默（同事不同需求）、唐一苇（同需求不同事）、江念（已关闭）都不在主线匹配里。
    assert active_user_ids(conn, "sunrise_hike", "companionship") == [2, 3]
    assert active_user_ids(conn, "sunrise_hike", "courage") == [4]
    assert active_user_ids(conn, "write_story", "expression") == [5]
    assert active_user_ids(conn, "solo_trip", "freedom") == [6]
    assert active_user_ids(conn, "learn_instrument", "companionship") == [7]


def test_jiang_nian_profile_is_same_pair_but_inactive(conn):
    profiles = all_rows(conn, "SELECT activity_key, need_key, active FROM match_profiles WHERE user_id = 8")
    assert profiles == [{"activity_key": "sunrise_hike", "need_key": "companionship", "active": 0}]


def test_profiles_share_only_a_note(conn):
    profiles = all_rows(conn, "SELECT * FROM match_profiles")
    assert all(p["exploration_id"] is None for p in profiles)
    notes = [p["share_note"] for p in profiles]
    assert all(0 < len(n) <= 200 for n in notes)
    assert len(set(notes)) == len(notes)


def test_every_profile_comes_from_an_open_regret_this_year(conn):
    for p in all_rows(conn, "SELECT user_id, activity_key FROM match_profiles"):
        assert all_rows(
            conn,
            "SELECT id FROM items WHERE user_id = ? AND activity_key = ? AND status = 'open' AND regret_level >= 1 AND target_year = ?",
            p["user_id"], p["activity_key"], YEAR,
        ), p


def test_consents(conn):
    assert {c["user_id"]: c["status"] for c in all_rows(conn, "SELECT * FROM persona_consents")} == {
        2: "granted", 5: "granted", 6: "revoked",
    }
    for user_id in (2, 5):
        c = consent(conn, user_id)
        assert c["audience"] == "connections"
        assert c["revoked_at"] is None
        assert set(json.loads(c["allowed_topics_json"])) <= set(catalog.NEEDS)
        # 主线需求必须在同意的话题里，否则演示时数字人会回避它。
        need = conn.execute("SELECT need_key FROM match_profiles WHERE user_id = ?", (user_id,)).fetchone()[0]
        assert need in json.loads(c["allowed_topics_json"])
    revoked = consent(conn, 6)
    assert json.loads(revoked["tone_json"]) == {}
    assert revoked["revoked_at"] > revoked["granted_at"]


def test_tones_have_contract_shape_and_differ(conn):
    zhou, xu = (json.loads(consent(conn, i)["tone_json"]) for i in (2, 5))
    for tone in (zhou, xu):
        assert set(tone) == {"openers", "particles", "closers", "sentence", "summary"}
        for key in ("openers", "particles", "closers", "summary"):
            assert tone[key] and all(isinstance(s, str) and s for s in tone[key])
    assert (zhou["sentence"], xu["sentence"]) == ("short", "long")
    for key in ("openers", "particles", "closers"):
        assert not set(zhou[key]) & set(xu[key])


def test_items_are_well_formed(conn):
    items = all_rows(conn, "SELECT * FROM items")
    assert {i["user_id"] for i in items} == {u["id"] for u in all_rows(conn, "SELECT id FROM users")}
    for i in items:
        assert 0 < len(i["title"]) <= 80
        assert i["activity_key"] is None or i["activity_key"] in catalog.ACTIVITIES
        if i["status"] == "done":
            assert i["regret_level"] == 0
            assert date.fromisoformat(i["completed_on"]).year < YEAR
            assert i["created_at"][:10] < i["completed_on"]
        else:
            assert i["completed_on"] is None


def test_years_follow_the_clock(conn, monkeypatch):
    before = all_rows(conn, "SELECT title, target_year, completed_on, created_at FROM items ORDER BY id")
    monkeypatch.setenv("LIFELIST_TODAY", "2031-01-01")
    seed.reset_and_seed(conn)
    after = all_rows(conn, "SELECT title, target_year, completed_on, created_at FROM items ORDER BY id")

    assert [i["title"] for i in after] == [i["title"] for i in before]
    assert [i["target_year"] for i in after] == [i["target_year"] + 5 for i in before]
    top = conn.execute("SELECT target_year FROM items WHERE user_id = 1 AND regret_level = 3").fetchall()
    assert [r["target_year"] for r in top] == [2031]
    # 元旦当天运行，也不应出现未来的日期。
    assert all(i["created_at"][:10] < "2031-01-01" for i in after)
    assert all(i["completed_on"] < "2031-01-01" for i in after if i["completed_on"])


def test_reset_and_seed_is_repeatable_and_clears_progress(conn):
    first = dump(conn)
    conn.execute("UPDATE items SET title = '改过的标题' WHERE user_id = 1")
    conn.execute(
        """INSERT INTO connections (requester_id, target_id, activity_key, need_key, status, created_at, updated_at)
           VALUES (1, 2, 'sunrise_hike', 'companionship', 'pending', ?, ?)""",
        (db.now(), db.now()),
    )
    for _ in range(2):
        seed.reset_and_seed(conn)
        assert dump(conn) == first


def test_seed_refuses_a_non_empty_database(conn):
    with pytest.raises(RuntimeError):
        seed.seed(conn)
