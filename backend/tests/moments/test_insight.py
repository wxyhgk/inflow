import json
import threading
import time
from types import SimpleNamespace

import httpx
import pytest

anthropic = pytest.importorskip("anthropic")

from app import config, db, main  # noqa: E402
from app.services import insight  # noqa: E402

FAMILY = {"icon": "family", "time": None, "weather": None, "people": "two", "mood": "tender"}


class Fake:
    """代替 Anthropic 客户端；测试绝不联网。answers 按顺序给出，最后一个一直重复。"""

    def __init__(self, *answers):
        self.answers, self.asked = list(answers), []
        self.messages = self

    def create(self, **request):
        self.asked.append(request["messages"][0]["content"])
        answer = self.answers.pop(0) if len(self.answers) > 1 else self.answers[0]
        if isinstance(answer, Exception):
            raise answer
        if isinstance(answer, str):
            return SimpleNamespace(stop_reason=answer, content=[])
        text = SimpleNamespace(type="text", text=json.dumps(answer))
        return SimpleNamespace(stop_reason="end_turn", content=[text])


def failure(kind, status):
    request = httpx.Request("POST", "https://example.invalid")
    return kind("x", response=httpx.Response(status, request=request), body=None)


@pytest.fixture
def working():
    """在后台跑真正的工作线程，只换掉客户端。"""
    stops = []

    def begin(client):
        stop = threading.Event()
        thread = threading.Thread(target=insight.work, args=(stop, client), daemon=True)
        thread.start()
        stops.append((stop, thread))
        return thread

    yield begin
    for stop, thread in stops:
        stop.set()
        thread.join(5)


def until(check):
    deadline = time.monotonic() + 5
    while not check():
        assert time.monotonic() < deadline
        time.sleep(0.02)


def scene(client, item_id):
    return next(i["scene"] for i in client.get("/api/items").json()["items"] if i["id"] == item_id)


def test_new_items_get_a_deeper_reading_and_renamed_ones_are_read_again(client, working):
    item = client.post("/api/items", json={"title": "终于跟我爸把话说开了", "status": "done"}).json()
    assert (item["scene"]["icon"], item["scene"]["source"]) == ("sprout", "keywords")
    fake = Fake(FAMILY)
    working(fake)
    until(lambda: scene(client, item["id"]) == {**FAMILY, "source": "haiku"})
    assert fake.asked[0] == item["title"]  # 最新的先读

    renamed = client.patch(f"/api/items/{item['id']}", json={"title": "跑完十公里"}).json()
    assert renamed["scene"]["source"] == "keywords"
    until(lambda: scene(client, item["id"])["source"] == "haiku")


def test_only_my_own_items_are_sent_and_each_only_once(client, working):
    fake = Fake(FAMILY)
    working(fake)
    with db.connect() as c:
        mine = {r[0] for r in c.execute("SELECT title FROM items WHERE user_id = 1")}
    until(lambda: len(fake.asked) >= len(mine))
    time.sleep(0.6)
    assert set(fake.asked) == mine and len(fake.asked) == len(mine)


@pytest.mark.parametrize("answer", ["refusal", "max_tokens", {**FAMILY, "icon": "dragon"}, {"icon": "family"}, []])
def test_an_unusable_answer_is_ignored(answer):
    assert insight.read(Fake(answer), "某件事") is None


def test_a_bad_key_stops_quietly_and_a_dropped_line_recovers(client, working):
    bad = Fake(failure(anthropic.AuthenticationError, 401))
    working(bad).join(5)
    assert len(bad.asked) == 1

    offline = anthropic.APIConnectionError(request=httpx.Request("POST", "https://example.invalid"))
    working(Fake(offline, FAMILY))
    until(lambda: scene(client, 1)["source"] == "haiku")


def test_without_a_key_nothing_starts(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "not-used")
    monkeypatch.setattr(insight, "connect", lambda: pytest.fail("没有密钥也去连接了"))
    assert insight.key() is None and not insight.start().is_set()


def test_the_key_file_is_never_served(client):
    (config.db_path().parent / "anthropic_key").write_text("secret-value")
    for path in ("/anthropic_key", "/data/anthropic_key", "/../backend/data/anthropic_key", "/api/media/anthropic_key"):
        assert "secret-value" not in client.get(path).text
    assert main.app
