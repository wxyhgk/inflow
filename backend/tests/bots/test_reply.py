"""机器人听懂一句话。用假的 Claude，绝不联网。"""

import json
from types import SimpleNamespace

import pytest

from app import config
from app.services import insight, needs

FOUND = {"danger": False, "items": [{"title": "跑完五公里", "done": True}], "name": "小满", "do": "none", "say": "记下了。"}


@pytest.fixture
def claude(client, monkeypatch):
    (config.db_path().parent / "anthropic_key").write_text("not-a-real-key")
    asked = []

    def answers(found, stop="end_turn"):
        def create(**kwargs):
            asked.append(kwargs)
            return SimpleNamespace(stop_reason=stop, content=[SimpleNamespace(type="text", text=json.dumps(found))])

        monkeypatch.setattr(insight, "connect", lambda: SimpleNamespace(messages=SimpleNamespace(create=create)))
        return asked

    return answers


def say(client, *lines):
    return client.post("/api/reply", json={"said": [{"me": i % 2 == 0, "text": t} for i, t in enumerate(lines)]})


def test_without_a_key_the_bot_is_told_to_use_keywords(client):
    assert client.get("/api/reply").json() == {"ready": False}
    assert (say(client, "你好").status_code, say(client, "你好").json()["detail"]["code"]) == (501, "no_reply_model")


def test_it_reads_the_whole_exchange_and_changes_nothing(client, claude):
    asked, before = claude(FOUND), client.get("/api/items").json()
    assert say(client, "跑完了五公里", "怎么叫你？", "小满").json() == {"support": None, **{k: v for k, v in FOUND.items() if k != "danger"}}
    assert asked[0]["messages"][0]["content"] == "对方：跑完了五公里\n你：怎么叫你？\n对方：小满"
    assert client.get("/api/items").json() == before


def test_support_comes_before_claude_and_after_it(client, claude):
    asked = claude({**FOUND, "danger": True})
    assert say(client, "我不想活了").json()["support"] == needs.SUPPORT_NOTICE and asked == []
    found = say(client, "撑不住了").json()
    assert found["support"] == needs.SUPPORT_NOTICE and found["items"] == []


def test_a_cut_off_answer_is_not_used(client, claude):
    claude(FOUND, stop="max_tokens")
    assert say(client, "你好").json()["detail"]["code"] == "reply_failed"
