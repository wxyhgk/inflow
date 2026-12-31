import pytest

from app import db
from app.services import connections, pairs

ME, ZHOU, SHEN, CHEN, JIANG = 1, 2, 3, 4, 8


@pytest.fixture
def matched(client):
    """我已开启「看日出 + 陪伴」的匹配。"""
    c = db.connect()
    c.execute(
        "INSERT INTO match_profiles (user_id, activity_key, need_key, created_at) VALUES (1, 'sunrise_hike', 'companionship', ?)",
        (db.now(),),
    )
    c.commit()
    yield c
    c.close()


def connect(client, target=ZHOU, need="companionship"):
    return client.post(
        "/api/connections",
        json={"target_user_id": target, "activity_key": "sunrise_hike", "need_key": need, "message": "你好"},
    )


def respond(client, connection_id, accept):
    return client.post(f"/api/connections/{connection_id}/simulate-response", json={"accept": accept})


def refused(response, status, code):
    return response.status_code == status and response.json()["detail"]["code"] == code


def test_request_then_accept(client, matched):
    created = connect(client)
    assert created.status_code == 201
    body = created.json()
    assert body["other"]["id"] == ZHOU and body["status"] == "pending" and body["message"] == "你好"
    assert body["deep_link_status"] is None and body["twin_available"] is True
    assert not pairs.are_connected(matched, ME, ZHOU)

    assert respond(client, body["id"], True).json()["status"] == "accepted"
    assert pairs.are_connected(matched, ZHOU, ME)
    assert refused(respond(client, body["id"], False), 409, "not_pending")
    assert [c["id"] for c in client.get("/api/connections").json()["connections"]] == [body["id"]]


def test_match_is_checked_again_on_the_server(client, matched):
    for target, need in [(CHEN, "companionship"), (CHEN, "courage"), (JIANG, "companionship"), (ME, "companionship"), (999, "companionship")]:
        assert refused(connect(client, target, need), 409, "not_matched")
    matched.execute("UPDATE match_profiles SET active = 0 WHERE user_id = 1")
    matched.commit()
    assert refused(connect(client), 409, "not_matched")


def test_no_second_live_connection_but_can_ask_again_after_a_decline(client, matched):
    first = connect(client).json()["id"]
    assert refused(connect(client), 409, "already_connected")
    assert respond(client, first, False).json()["status"] == "declined"
    second = connect(client)
    assert second.status_code == 201 and second.json()["id"] != first


def test_only_the_requester_may_simulate_and_strangers_see_nothing(client, matched):
    pair = ("sunrise_hike", "companionship")
    now = db.now()
    add = "INSERT INTO connections (requester_id, target_id, activity_key, need_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
    incoming = matched.execute(add, (ZHOU, ME, *pair, now, now)).lastrowid
    foreign = matched.execute(add, (ZHOU, SHEN, *pair, now, now)).lastrowid
    matched.commit()
    assert refused(respond(client, incoming, True), 403, "not_requester")
    assert refused(respond(client, foreign, True), 404, "not_found")
    assert refused(client.get(f"/api/connections/{foreign}"), 404, "not_found")
    assert refused(client.get(f"/api/connections/{foreign}/messages"), 404, "not_found")


def test_messages_need_an_accepted_connection_and_replies_are_marked_simulated(client, matched):
    connection_id = connect(client).json()["id"]
    path = f"/api/connections/{connection_id}/messages"
    assert refused(client.post(path, json={"body": "在吗"}), 409, "not_connected")
    respond(client, connection_id, True)

    replies = []
    for n in range(6):
        sent = client.post(path, json={"body": f"第 {n} 封"})
        assert sent.status_code == 201
        message, reply = sent.json()["message"], sent.json()["simulated_reply"]
        assert (message["mine"], message["simulated"], message["body"]) == (True, False, f"第 {n} 封")
        assert (reply["mine"], reply["simulated"], reply["sender_id"]) == (False, True, ZHOU)
        replies.append(reply["body"])
    assert replies[:4] == [
        connections.ACTIVITY_REPLIES["sunrise_hike"][0],
        connections.NEED_REPLIES["companionship"][0],
        connections.ACTIVITY_REPLIES["sunrise_hike"][1],
        connections.NEED_REPLIES["companionship"][1],
    ]
    assert replies[4:] == [connections.LAST_REPLY] * 2
    assert len(client.get(path).json()["messages"]) == 12
    assert client.post(path, json={"body": " 　"}).status_code == 422
    assert client.post(path, json={"body": "长" * 1001}).status_code == 422


def test_close_ends_the_deep_link_and_stops_messages(client, matched):
    connection_id = connect(client).json()["id"]
    respond(client, connection_id, True)
    client.post(f"/api/connections/{connection_id}/deep-link")
    closed = client.post(f"/api/connections/{connection_id}/close").json()
    assert closed["status"] == "closed" and closed["deep_link_status"] == "ended"
    assert refused(client.post(f"/api/connections/{connection_id}/messages", json={"body": "还在吗"}), 409, "not_connected")
    assert refused(client.post(f"/api/connections/{connection_id}/close"), 409, "already_closed")
    assert not pairs.are_connected(matched, ME, ZHOU)


def test_every_activity_and_need_has_replies():
    from app.catalog import ACTIVITIES, NEEDS

    assert connections.ACTIVITY_REPLIES.keys() == ACTIVITIES.keys()
    assert connections.NEED_REPLIES.keys() == NEEDS.keys()
