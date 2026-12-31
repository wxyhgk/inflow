import json

import pytest
from fastapi import HTTPException

from app import db
from app.services import matching

ME, ZHOU, SHEN, CHEN, TANG, JIANG = 1, 2, 3, 4, 7, 8


def add_exploration(conn, activity="sunrise_hike", need="companionship", status="confirmed", support=0):
    """直接写入一条探索，跳过问答，只测匹配规则。"""
    now = db.now()
    item = conn.execute(
        "INSERT INTO items (user_id, title, regret_level, target_year, activity_key, created_at) VALUES (1, '测试事项', 3, 2026, ?, ?)",
        (activity, now),
    ).lastrowid
    return conn.execute(
        """INSERT INTO explorations (user_id, item_id, status, step, confirmed_need, support_flag, created_at, updated_at)
           VALUES (1, ?, ?, 4, ?, ?, ?, ?)""",
        (item, status, need if status == "confirmed" else None, support, now, now),
    ).lastrowid


def matched_ids(conn, exploration_id):
    return [m["user"]["id"] for m in matching.find_matches(conn, ME, exploration_id)["matches"]]


def error_of(call, *args):
    with pytest.raises(HTTPException) as caught:
        call(*args)
    return caught.value.status_code, caught.value.detail["code"]


def test_nothing_is_shown_until_i_opt_in(conn):
    exploration = add_exploration(conn)
    result = matching.find_matches(conn, ME, exploration)
    assert result["profile"] is None and result["matches"] == [] and result["simulated"] is True

    matching.save_profile(conn, ME, exploration, "想有人一起", True)
    assert matched_ids(conn, exploration)

    matching.save_profile(conn, ME, exploration, "想有人一起", False)
    result = matching.find_matches(conn, ME, exploration)
    assert result["profile"]["active"] is False and result["matches"] == []


def test_both_activity_and_need_must_be_equal(conn):
    exploration = add_exploration(conn)
    matching.save_profile(conn, ME, exploration, "", True)
    result = matching.find_matches(conn, ME, exploration)
    ids = [m["user"]["id"] for m in result["matches"]]
    assert {ZHOU, SHEN} <= set(ids)
    assert not {ME, CHEN, TANG, JIANG} & set(ids)  # 本人、需求不同、活动不同、未开启
    for m in result["matches"]:
        assert (m["activity"]["key"], m["need"]["key"]) == ("sunrise_hike", "companionship")
        assert m["connection"] is None
    twins = {m["user"]["id"]: m["twin_available"] for m in result["matches"]}
    assert twins[ZHOU] is True and twins[SHEN] is False


def test_no_match_is_reported_as_empty(conn):
    exploration = add_exploration(conn, "learn_swim", "peace")
    matching.save_profile(conn, ME, exploration, "", True)
    assert matched_ids(conn, exploration) == []


def test_response_never_leaks_the_other_persons_private_answers(conn):
    now = db.now()
    item = conn.execute(
        "INSERT INTO items (user_id, title, note, regret_level, target_year, activity_key, created_at) VALUES (?, '私密标题', '私密备注', 3, 2026, 'sunrise_hike', ?)",
        (ZHOU, now),
    ).lastrowid
    theirs = conn.execute(
        """INSERT INTO explorations (user_id, item_id, status, step, confirmed_need, statement, created_at, updated_at)
           VALUES (?, ?, 'confirmed', 4, 'companionship', '私密陈述', ?, ?)""",
        (ZHOU, item, now, now),
    ).lastrowid
    conn.execute(
        "INSERT INTO exploration_answers (exploration_id, step, question, answer, created_at) VALUES (?, 1, '问', '私密回答', ?)",
        (theirs, now),
    )
    conn.execute("UPDATE match_profiles SET exploration_id = ? WHERE user_id = ?", (theirs, ZHOU))

    exploration = add_exploration(conn)
    matching.save_profile(conn, ME, exploration, "", True)
    matches = matching.find_matches(conn, ME, exploration)["matches"]
    assert ZHOU in [m["user"]["id"] for m in matches]
    for m in matches:
        assert set(m) == {"user", "activity", "need", "share_note", "twin_available", "connection", "real"}
        assert set(m["user"]) == {"id", "display_name", "city", "bio", "avatar_hue"}
    text = json.dumps(matches, ensure_ascii=False)
    assert "私密" not in text and "regret" not in text and "statement" not in text


def test_second_exploration_updates_the_same_profile(conn):
    first, second = add_exploration(conn), add_exploration(conn)
    a = matching.save_profile(conn, ME, first, "第一次", True)
    b = matching.save_profile(conn, ME, second, "第二次", True)
    assert b["id"] == a["id"]
    assert (b["exploration_id"], b["share_note"]) == (second, "第二次")
    assert len(matching.get_profiles(conn, ME)) == 1


def test_changing_activity_closes_the_old_match_and_opting_out_always_works(conn):
    exploration = add_exploration(conn)
    matching.save_profile(conn, ME, exploration, "", True)
    set_activity = "UPDATE items SET activity_key = ? WHERE id = (SELECT item_id FROM explorations WHERE id = ?)"

    conn.execute(set_activity, ("learn_swim", exploration))
    matching.save_profile(conn, ME, exploration, "", True)
    assert [p["activity"]["key"] for p in matching.get_profiles(conn, ME)] == ["learn_swim"]
    assert not matching.is_match(conn, ME, ZHOU, "sunrise_hike", "companionship")

    conn.execute(set_activity, (None, exploration))
    assert matching.save_profile(conn, ME, exploration, "", False)["active"] is False


def test_save_profile_rejections(conn):
    save = matching.save_profile
    assert error_of(save, conn, ME, add_exploration(conn, status="active"), "", True) == (409, "not_confirmed")
    assert error_of(save, conn, ME, add_exploration(conn, activity=None), "", True) == (409, "activity_required")
    assert error_of(save, conn, ME, 9999, "", True) == (404, "not_found")
    assert error_of(save, conn, ZHOU, add_exploration(conn), "", True) == (404, "not_found")
    flagged = add_exploration(conn, status="active", support=1)
    assert error_of(save, conn, ME, flagged, "", True) == (409, "support_first")
    assert error_of(matching.find_matches, conn, ME, flagged) == (409, "support_first")


def test_is_match_needs_both_sides_active_and_two_people(conn):
    exploration = add_exploration(conn)
    pair = ("sunrise_hike", "companionship")
    assert not matching.is_match(conn, ME, ZHOU, *pair)
    matching.save_profile(conn, ME, exploration, "", True)
    assert matching.is_match(conn, ME, ZHOU, *pair)
    assert not matching.is_match(conn, ME, JIANG, *pair)
    assert not matching.is_match(conn, ME, ME, *pair)


def test_http_routes(client):
    c = db.connect()
    exploration = add_exploration(c)
    c.commit()
    c.close()
    assert client.get("/api/matches/profiles").json() == {"profiles": []}
    body = {"exploration_id": exploration, "share_note": "  一起慢慢走  ", "active": True}
    saved = client.put("/api/matches/profile", json=body)
    assert saved.status_code == 200 and saved.json()["share_note"] == "一起慢慢走"
    found = client.get("/api/matches", params={"exploration_id": exploration}).json()
    assert found["profile"] == saved.json() and found["matches"] and found["rule"]
    assert client.put("/api/matches/profile", json={**body, "share_note": "长" * 201}).status_code == 422
