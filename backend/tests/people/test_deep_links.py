import pytest

from app import db
from app.catalog import ACTIVITIES, NEEDS
from app.services import deep_links

ZHOU, SHEN = 2, 3


@pytest.fixture
def connection_id(client):
    """我和周屿之间一条已接受的连接。"""
    c = db.connect()
    created = add_connection(c, 1, ZHOU, "accepted")
    c.close()
    return created


def add_connection(c, requester, target, status):
    now = db.now()
    created = c.execute(
        """INSERT INTO connections (requester_id, target_id, activity_key, need_key, status, created_at, updated_at)
           VALUES (?, ?, 'sunrise_hike', 'companionship', ?, ?, ?)""",
        (requester, target, status, now, now),
    ).lastrowid
    c.commit()
    return created


def invite(client, connection_id):
    return client.post(f"/api/connections/{connection_id}/deep-link")


def act(client, link_id, action, body=None):
    return client.post(f"/api/deep-links/{link_id}/{action}", json=body)


def first_step(client, link_id, text):
    return client.put(f"/api/deep-links/{link_id}/first-step", json={"text": text})


def refused(response, status, code):
    return response.status_code == status and response.json()["detail"]["code"] == code


def test_three_layers_then_a_first_step(client, connection_id):
    path = f"/api/connections/{connection_id}/deep-link"
    assert client.get(path).json() == {"deep_link": None}
    created = invite(client, connection_id)
    assert created.status_code == 201
    link = created.json()
    assert link["status"] == "invited" and link["layer"] == 1 and link["simulated"] is True
    assert ACTIVITIES["sunrise_hike"] in link["layers"][0]["prompt"]
    assert act(client, link["id"], "simulate-response", {"accept": True}).json()["status"] == "active"

    for n in range(1, 4):
        before = client.get(path).json()["deep_link"]
        assert before["layer"] == n
        assert all(x["their_answer"] is None for x in before["layers"][n - 1 :])
        assert refused(first_step(client, link["id"], "太早了"), 409, "layers_incomplete")
        after = act(client, link["id"], "answers", {"answer": f"我的第 {n} 层"}).json()
        assert after["layer"] == n + 1
        assert after["layers"][n - 1]["my_answer"] == f"我的第 {n} 层"
        assert after["layers"][n - 1]["their_answer"]

    assert refused(act(client, link["id"], "answers", {"answer": "再来"}), 409, "layers_done")
    assert first_step(client, link["id"], "  周六先去爬一座矮山  ").json()["first_step"] == "周六先去爬一座矮山"

    c = db.connect()
    stored = c.execute("SELECT user_id, simulated FROM deep_link_answers ORDER BY id").fetchall()
    c.close()
    assert [tuple(r) for r in stored] == [(1, 0), (ZHOU, 1)] * 3


def test_their_answer_stays_hidden_even_if_already_stored(client, connection_id):
    link_id = invite(client, connection_id).json()["id"]
    c = db.connect()
    c.execute(
        "INSERT INTO deep_link_answers (deep_link_id, user_id, layer, answer, simulated, created_at) VALUES (?, ?, 1, '先写好的', 1, ?)",
        (link_id, ZHOU, db.now()),
    )
    c.commit()
    c.close()
    shown = client.get(f"/api/connections/{connection_id}/deep-link")
    assert "先写好的" not in shown.text


def test_invite_needs_an_accepted_connection_and_only_one_at_a_time(client, connection_id):
    c = db.connect()
    pending = add_connection(c, 1, SHEN, "pending")
    foreign = add_connection(c, ZHOU, SHEN, "accepted")
    c.close()
    assert refused(invite(client, pending), 409, "not_connected")
    assert refused(invite(client, foreign), 404, "not_found")
    assert invite(client, connection_id).status_code == 201
    assert refused(invite(client, connection_id), 409, "already_invited")


def test_answers_need_consent_and_text(client, connection_id):
    link_id = invite(client, connection_id).json()["id"]
    assert refused(act(client, link_id, "answers", {"answer": "等不及"}), 409, "not_active")
    act(client, link_id, "simulate-response", {"accept": True})
    assert refused(act(client, link_id, "simulate-response", {"accept": True}), 409, "not_pending")
    assert act(client, link_id, "answers", {"answer": "   "}).status_code == 422
    assert client.get(f"/api/connections/{connection_id}/deep-link").json()["deep_link"]["layer"] == 1


def test_declined_or_ended_links_stop_and_can_be_asked_again(client, connection_id):
    declined = invite(client, connection_id).json()["id"]
    assert act(client, declined, "simulate-response", {"accept": False}).json()["status"] == "declined"
    assert refused(act(client, declined, "answers", {"answer": "喂"}), 409, "not_active")

    ended = invite(client, connection_id).json()["id"]
    act(client, ended, "simulate-response", {"accept": True})
    assert act(client, ended, "end").json()["status"] == "ended"
    assert refused(act(client, ended, "answers", {"answer": "喂"}), 409, "not_active")
    assert refused(first_step(client, ended, "喂"), 409, "not_active")
    assert refused(act(client, ended, "end"), 409, "already_ended")
    assert client.get(f"/api/connections/{connection_id}").json()["deep_link_status"] == "ended"


def test_strangers_cannot_reach_a_link(client):
    c = db.connect()
    foreign = add_connection(c, ZHOU, SHEN, "accepted")
    link_id = deep_links.invite(c, ZHOU, foreign)["id"]
    c.commit()
    c.close()
    assert refused(act(client, link_id, "end"), 404, "not_found")
    assert refused(act(client, link_id, "answers", {"answer": "喂"}), 404, "not_found")


def test_every_activity_and_need_has_answers():
    assert deep_links.SMALL_THINGS.keys() == ACTIVITIES.keys()
    assert deep_links.MEANINGS.keys() == deep_links.COMPANY.keys() == NEEDS.keys()
