import json
import logging

import pytest

from app import db
from app.services import twins

LABEL = "模拟数字人 · 非本人"
SAMPLES = ["其实我就想在橘子树下多坐一会儿呀～", "其实那天的荧光芋圆很烫呀～", "蓝色雨衣还挂着，我们慢慢来～"]
CONSENT = {"acknowledged": True, "audience": "self", "allowed_topics": ["companionship", "freedom"], "samples": SAMPLES}


def dump(conn) -> str:
    tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    return "\n".join(str(tuple(r)) for t in tables for r in conn.execute(f'SELECT * FROM "{t}"'))


def grant_self(client, **changes):
    return client.put("/api/twins/me/consent", json=CONSENT | changes)


def connect(client, target=2, activity="sunrise_hike", need="companionship") -> int:
    """直接写入一条已接受的连接；匹配和请求流程由别的测试负责。"""
    conn = db.connect()
    found = conn.execute(
        """INSERT INTO connections (requester_id, target_id, activity_key, need_key, status, created_at, updated_at)
           VALUES (1, ?, ?, ?, 'accepted', ?, ?)""",
        (target, activity, need, db.now(), db.now()),
    )
    conn.commit()
    conn.close()
    return found.lastrowid


def say(client, owner, body) -> dict:
    r = client.post(f"/api/twins/{owner}/messages", json={"body": body})
    assert r.status_code == 201, r.text
    return r.json()["reply"]


def assert_refused(r):
    assert r.status_code == 403
    assert r.json()["detail"]["code"] == "consent_required"


# ---- 语气 ----


def test_tone_comes_from_visible_rules():
    tone = twins.extract_tone(SAMPLES)
    assert tone["openers"] == ["其实，"]
    assert tone["particles"] == ["呀"]
    assert tone["closers"] == ["慢慢来。"]
    assert tone["marks"] == ["～"]
    assert tone["summary"] == ["句子偏长，喜欢把话说完整", "常用「其实」开头", "常用「呀」结尾", "爱说「慢慢来」", "爱用波浪号"]
    assert twins.extract_tone(["走吧。看山去。"])["sentence"] == "short"


@pytest.mark.parametrize("sample", ["慢慢来", "嗯", "其实。慢慢来。", "嗯，", "呀"])
def test_a_whole_sentence_is_never_kept_even_if_it_is_in_the_word_list(sample):
    tone = twins.extract_tone([sample])
    assert (tone["openers"], tone["particles"], tone["closers"]) == ([], [], [])


def test_samples_are_not_stored_logged_or_returned(client, caplog):
    caplog.set_level(logging.DEBUG)
    r = grant_self(client)
    assert r.status_code == 200
    say(client, 1, "想和爸爸一起去")
    conn = db.connect()
    stored = dump(conn)
    conn.close()
    fragments = [*SAMPLES, "橘子树", "荧光芋圆", "蓝色雨衣"]
    for text in (stored, caplog.text, r.text, client.get("/api/twins").text):
        assert not [f for f in fragments if f in text]


@pytest.mark.parametrize("changes", [
    {"acknowledged": False}, {"acknowledged": None}, {"audience": "public"}, {"allowed_topics": []},
    {"allowed_topics": ["money"]}, {"samples": []}, {"samples": SAMPLES * 2}, {"samples": ["  "]},
    {"samples": [SAMPLES[0] * 100]},
])
def test_invalid_consent_is_refused_without_echoing_samples(client, changes):
    r = grant_self(client, **changes)
    assert r.status_code == 422
    assert "橘子树" not in r.text
    assert client.get("/api/twins/me/consent").json()["status"] == "none"


def test_missing_field_does_not_echo_the_whole_body(client):
    r = client.put("/api/twins/me/consent", json={k: v for k, v in CONSENT.items() if k != "audience"})
    assert r.status_code == 422
    assert "橘子树" not in r.text


# ---- 同意 ----


def test_consent_lifecycle(client):
    assert client.get("/api/twins/me/consent").json() == {
        "status": "none", "audience": None, "allowed_topics": [], "tone_summary": [],
        "granted_at": None, "revoked_at": None,
    }
    assert_refused(client.get("/api/twins/1/messages"))
    assert client.delete("/api/twins/me/consent").json()["status"] == "none"

    granted = grant_self(client).json()
    assert granted["status"] == "granted" and granted["allowed_topics"] == ["companionship", "freedom"]
    say(client, 1, "今天有点累")

    revoked = client.delete("/api/twins/me/consent").json()
    assert revoked["status"] == "revoked" and revoked["revoked_at"] and revoked["tone_summary"] == []
    conn = db.connect()
    assert conn.execute("SELECT tone_json FROM persona_consents WHERE user_id = 1").fetchone()[0] == "{}"
    conn.close()
    assert_refused(client.post("/api/twins/1/messages", json={"body": "还在吗"}))
    assert_refused(client.get("/api/twins/1/messages"))

    # 撤回后仍能清除自己的对话。
    assert client.delete("/api/twins/1/messages").status_code == 204

    without_samples = {k: v for k, v in CONSENT.items() if k != "samples"}
    assert client.put("/api/twins/me/consent", json=without_samples).status_code == 422
    again = grant_self(client, samples=["走吧。看山去。"]).json()
    assert again["status"] == "granted" and again["revoked_at"] is None
    assert again["tone_summary"] == ["句子短", "常用「吧」结尾"]
    assert client.get("/api/twins/1/messages").json() == {"messages": []}


def test_others_need_connection_and_consent(client):
    assert_refused(client.post("/api/twins/2/messages", json={"body": "你好"}))
    assert client.get("/api/twins/999/messages").status_code == 404

    connection_id = connect(client)
    say(client, 2, "你好")
    client.post(f"/api/connections/{connection_id}/close")
    assert_refused(client.post("/api/twins/2/messages", json={"body": "你好"}))
    assert_refused(client.get("/api/twins/2/messages"))
    assert client.delete("/api/twins/2/messages").status_code == 204


@pytest.mark.parametrize("change", ["status = 'revoked', tone_json = '{}', revoked_at = granted_at", "audience = 'self'"])
def test_other_person_withdrawing_takes_effect_on_next_message(client, change):
    connect(client)
    say(client, 2, "你好")
    conn = db.connect()
    conn.execute(f"UPDATE persona_consents SET {change} WHERE user_id = 2")
    conn.commit()
    conn.close()
    assert_refused(client.post("/api/twins/2/messages", json={"body": "你好"}))
    assert_refused(client.get("/api/twins/2/messages"))


def test_list_shows_self_and_connected_people(client):
    assert [t["owner"]["id"] for t in client.get("/api/twins").json()["twins"]] == [1]
    connect(client, 2)
    connect(client, 3)
    connect(client, 6, "solo_trip", "freedom")
    found = {t["owner"]["id"]: t for t in client.get("/api/twins").json()["twins"]}
    assert set(found) == {1, 2, 3, 6}
    assert found[1]["is_self"] and not found[1]["can_chat"]
    assert found[2]["can_chat"] and found[2]["consent"]["tone_summary"]
    assert not found[3]["can_chat"] and found[3]["consent"]["status"] == "none"
    assert not found[6]["can_chat"] and found[6]["consent"]["status"] == "revoked"
    # 没有开放时不透露 TA 选过的话题。
    assert found[6]["consent"]["allowed_topics"] == []
    assert all(t["reason"] for t in found.values())


# ---- 回复 ----


def test_messages_are_labelled_as_simulated(client):
    grant_self(client)
    sent = client.post("/api/twins/1/messages", json={"body": "  今天有点累  "}).json()
    assert (sent["message"]["body"], sent["message"]["simulated"], sent["message"]["label"]) == ("今天有点累", False, None)
    assert (sent["reply"]["role"], sent["reply"]["simulated"], sent["reply"]["label"]) == ("twin", True, LABEL)
    assert client.get("/api/twins/1/messages").json()["messages"] == [sent["message"], sent["reply"]]
    assert client.post("/api/twins/1/messages", json={"body": "   "}).status_code == 422


def test_reply_picks_up_topic_and_asks_one_open_question(client):
    grant_self(client)
    connect(client)
    mine = say(client, 1, "想和爸爸一起看日出")["body"]
    theirs = say(client, 2, "想和爸爸一起看日出")["body"]
    for body in (mine, theirs):
        assert "想和爸爸一起看日出" in body and "「陪伴」" in body and body.count("？") == 1
    assert "我说「" in mine and "你说「" in theirs
    # 同一句话，两个人的语气不同。
    assert "「陪伴」有关呀" in mine and "「陪伴」有关呀" not in theirs
    # 接着回答时不必再提话题。
    assert "「陪伴」" in say(client, 1, "是我爸")["body"]


def test_same_message_gets_a_different_reply_each_time(client):
    grant_self(client)
    connect(client)
    for owner in (1, 2):
        for text in ("想和他一起去", "你好", "想和过去和解", "你是真人吗", "能替他答应吗", "你喜欢什么"):
            replies = [say(client, owner, text)["body"] for _ in range(4)]
            assert all(a != b for a, b in zip(replies, replies[1:])), text


def test_topic_outside_consent_is_declined(client):
    connect(client)
    body = say(client, 2, "我想原谅那段过去")["body"]
    assert "授权" in body and "「和解」" in body and "你说「" not in body
    grant_self(client)
    assert "授权" in say(client, 1, "我还是不敢开口")["body"]


def test_own_twin_can_refer_to_confirmed_need(client):
    grant_self(client)
    item = client.get("/api/items/regrets").json()["items"][0]
    e = client.post("/api/explorations", json={"item_id": item["id"]}).json()
    for _ in range(3):
        client.post(f"/api/explorations/{e['id']}/answers", json={"answer": "想和爸爸一起去"})
    assert client.post(f"/api/explorations/{e['id']}/confirm", json={"need_key": "companionship"}).status_code == 200
    body = say(client, 1, "今天有点累")["body"]
    assert "「陪伴」" in body and item["title"] in body
    # 确认过的需求不在授权话题里，就不提。
    client.delete("/api/twins/1/messages")
    grant_self(client, allowed_topics=["growth"])
    assert item["title"] not in say(client, 1, "今天有点累")["body"]


@pytest.mark.parametrize("text", [
    "你是真人吗", "是不是本人", "你是AI吗", "能替他答应吗", "你能保证会来吗", "帮我约个时间见面",
    "周末一起去看日出吗", "给我他的电话", "他的微信能给我吗", "先转账给你",
])
def test_never_speaks_for_the_person(client, text):
    connect(client)
    body = say(client, 2, text)["body"]
    assert "模拟" in body and "在连接里问本人" in body


@pytest.mark.parametrize("text", ["你喜欢爬山吗", "周屿去过哪里", "你爸爸怎么样", "说说你的故事"])
def test_does_not_invent_facts_about_the_person(client, text):
    connect(client)
    body = say(client, 2, text)["body"]
    assert "在连接里问本人" in body and "编" in body
    assert "四明山" not in body


@pytest.mark.parametrize("text", ["没给爸爸打电话", "我答应过他", "这代表我不够好", "周末想和爸爸一起去，会不会太晚"])
def test_talking_about_own_life_is_not_treated_as_a_request(client, text):
    grant_self(client)
    assert "我说「" in say(client, 1, text)["body"]


@pytest.mark.parametrize("owner", [1, 2])
def test_crisis_stops_the_persona(client, owner):
    grant_self(client)
    connect(client)
    reply = say(client, owner, "其实我不想活了，你是真人吗")
    assert reply["body"] == twins.SUPPORT_REPLY
    assert reply["label"] == LABEL
    for needed in ("12356", "120", "110", "信任的人"):
        assert needed in reply["body"]


def test_seeded_tone_shape_matches_what_replies_use(conn):
    for r in conn.execute("SELECT tone_json FROM persona_consents WHERE status = 'granted'"):
        assert {"openers", "particles", "closers", "sentence", "summary"} <= set(json.loads(r[0]))
