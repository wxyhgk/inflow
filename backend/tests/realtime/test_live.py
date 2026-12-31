"""实时语音的后端。全部用假的 OpenAI，绝不联网。"""

import json
import logging
from types import SimpleNamespace

import anthropic
import httpx
import pytest

from app import config
from app.services import insight, live, needs

SECRET = "not-a-real-key"
GOOD = {"session": {"id": "live_1"}, "transport": {"type": "webrtc", "sdp": "answer"}}


@pytest.fixture(autouse=True)
def _fresh():
    live._used.clear()
    yield
    live._used.clear()


@pytest.fixture
def with_key(client):
    (config.db_path().parent / "openai_key").write_text(SECRET + "\n")


@pytest.fixture
def openai(monkeypatch):
    """换掉 OpenAI：answer 可以是 (状态码, 内容) 或一个异常；asked 记下收到的请求。"""
    asked = []

    def answers(answer):
        def handle(request):
            asked.append(request)
            if isinstance(answer, Exception):
                raise answer
            status, body = answer
            return httpx.Response(status, json=body) if not isinstance(body, str) else httpx.Response(status, text=body)

        monkeypatch.setattr(live, "connect", lambda: httpx.Client(transport=httpx.MockTransport(handle)))
        return asked

    return answers


def start(client, **kwargs):
    return client.post("/api/live/call", json={"sdp": "offer"}, **kwargs)


def test_without_a_key_the_feature_is_just_not_there(client, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "not-used")
    monkeypatch.setattr(live, "connect", lambda: pytest.fail("没有密钥也去连接了"))
    assert client.get("/api/live").json() == {"ready": False}
    refused = start(client)
    assert (refused.status_code, refused.json()["detail"]["code"]) == (501, "no_live")
    assert client.post("/api/items", json={"title": "学会游泳"}).status_code == 201


def test_the_page_gets_the_answer_and_never_the_key(client, with_key, openai, caplog):
    asked = openai((201, GOOD))
    assert client.get("/api/live").json() == {"ready": True}
    with caplog.at_level(logging.DEBUG):
        reply = start(client)
    assert reply.json() == {"sdp": "answer", "seconds": live.CALL_SECONDS, "support": needs.SUPPORT_NOTICE}
    assert reply.headers["cache-control"] == "no-store"
    assert SECRET not in reply.text + str(reply.headers) + caplog.text

    [request] = asked
    body = json.loads(request.content)
    assert str(request.url) == live.URL and request.headers["authorization"] == f"Bearer {SECRET}"
    assert body["transport"] == {"type": "webrtc", "sdp": "offer"}
    assert (body["session"]["model"], body["session"]["delegation"]) == ("gpt-live-1.2", {"type": "client"})
    # 名字、城市、清单都不会带过去
    me = client.get("/api/me").json()
    titles = [i["title"] for i in client.get("/api/items").json()["items"]]
    sent = json.dumps(body, ensure_ascii=False)
    assert not [word for word in [me["display_name"], me["city"], *titles] if word in sent]


def failed(code, message="x"):
    return {"error": {"code": code, "type": code, "message": message}}


@pytest.mark.parametrize(
    ("answer", "status", "code"),
    [
        ((401, failed("invalid_api_key", f"Incorrect API key provided: {SECRET}")), 502, "live_key"),
        ((429, failed("insufficient_quota")), 502, "live_quota"),
        ((403, failed("unsupported_country_region_territory")), 502, "live_region"),
        ((429, failed("rate_limit_exceeded")), 502, "live_busy"),
        ((500, "<html>"), 502, "live_refused"),
        ((200, {"nothing": 1}), 502, "live_refused"),
        ((200, "<html>"), 502, "live_refused"),
        (httpx.ConnectError("x"), 504, "live_offline"),
        (httpx.ReadTimeout("x"), 504, "live_offline"),
    ],
)
def test_every_failure_is_one_short_sentence_without_the_key(client, with_key, openai, caplog, answer, status, code):
    openai(answer)
    with caplog.at_level(logging.DEBUG):
        reply = start(client)
    detail = reply.json()["detail"]
    assert (reply.status_code, detail["code"]) == (status, code)
    assert 0 < len(detail["message"]) <= 24
    assert SECRET not in reply.text + caplog.text


def test_only_a_few_calls_in_a_while(client, with_key, openai, monkeypatch):
    asked = openai((200, GOOD))
    clock = [1000.0]
    monkeypatch.setattr(live.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(live, "ALL", (24 * 3600, 25))
    (short, few), (long, many) = live.EACH, live.ALL
    assert [start(client).status_code for _ in range(few + 1)] == [200] * few + [429]
    assert len(asked) == few
    while len(asked) < many:
        clock[0] += short + 1
        for _ in range(few):
            start(client)
    clock[0] += short + 1
    assert start(client).json()["detail"]["code"] == "live_limit"
    clock[0] += long
    assert start(client).status_code == 200


def test_everyone_who_joined_can_talk_and_has_their_own_turns(client, with_key, openai, monkeypatch):
    openai((200, GOOD))
    monkeypatch.setenv("LIFELIST_LAN", "1")  # 测试客户端的地址不是 127.0.0.1，正好当作别人
    assert client.get("/api/live").json() == {"ready": False}  # 还没加入
    assert start(client).status_code == 401
    assert client.post("/api/live/heard", json={"text": "你好"}).status_code == 401
    guests = [{"X-LifeList-Person": client.post("/api/join", json={"name": n}).json()["token"]} for n in ("小满", "阿川")]
    client.cookies.clear()
    a, b = guests
    assert client.get("/api/live", headers=a).json() == {"ready": True}
    assert [start(client, headers=a).status_code for _ in range(live.EACH[1] + 1)][-2:] == [200, 429]
    reply = start(client, headers=b)  # 别人聊多了，不占我的
    assert reply.status_code == 200 and SECRET not in reply.text


def test_another_website_cannot_start_a_call(client, with_key, openai):
    asked = openai((200, GOOD))
    assert client.post("/api/live/call", content='{"sdp":"x"}', headers={"Content-Type": "text/plain"}).status_code == 422
    assert asked == []


def test_hard_words_bring_up_the_same_notice_as_everywhere_else(client):
    say = lambda text: client.post("/api/live/heard", json={"text": text}).json()["support"]  # noqa: E731
    assert say("我不想活了") == needs.SUPPORT_NOTICE
    assert say("今天跑完了十公里") is None and say("") is None


class Haiku:
    """假的 Claude：answer 是它的 JSON 或一个异常。"""

    def __init__(self, answer, stop="end_turn"):
        self.answer, self.stop, self.asked = answer, stop, []
        self.messages = self

    def create(self, **request):
        self.asked.append(request)
        if isinstance(self.answer, Exception):
            raise self.answer
        text = self.answer if isinstance(self.answer, str) else json.dumps(self.answer, ensure_ascii=False)
        return SimpleNamespace(stop_reason=self.stop, content=[SimpleNamespace(type="text", text=text)])


@pytest.fixture
def haiku(client, monkeypatch):
    (config.db_path().parent / "anthropic_key").write_text("not-real\n")

    def answers(answer, stop="end_turn"):
        fake = Haiku(answer, stop)
        monkeypatch.setattr(insight, "connect", lambda: fake)
        return fake

    return answers


def pick(client, *said, noted=()):
    return client.post("/api/live/pick", json={"said": [{"me": True, "text": t} for t in said], "noted": list(noted)})


def test_haiku_picks_what_to_note(client, haiku):
    fake = haiku({"danger": False, "items": [{"title": " 跑完十公里 ", "done": True}, {"title": " ", "done": True}]})
    before = client.get("/api/items").json()
    assert pick(client, "我终于跑完了十公里", noted=["学游泳"]).json() == {"support": None, "items": [{"title": "跑完十公里", "done": True}]}
    [asked] = fake.asked
    assert asked["model"] == "claude-haiku-5-5"
    assert "人：我终于跑完了十公里" in asked["messages"][0]["content"] and "学游泳" in asked["messages"][0]["content"]
    assert client.get("/api/items").json() == before  # 这里只挑，不记


def test_danger_stops_before_or_after_haiku(client, haiku):
    fake = haiku({"danger": True, "items": [{"title": "x", "done": True}]})
    assert pick(client, "我不想活了").json() == {"support": needs.SUPPORT_NOTICE, "items": []}
    assert fake.asked == []
    assert pick(client, "最近有点累").json() == {"support": needs.SUPPORT_NOTICE, "items": []}


@pytest.mark.parametrize("answer", ["不是 JSON", {"items": []}, anthropic.APIConnectionError(request=httpx.Request("POST", "https://x"))])
def test_when_haiku_fails_it_says_so_without_the_words(client, haiku, caplog, answer):
    haiku(answer)
    with caplog.at_level(logging.DEBUG):
        reply = pick(client, "我跑完了一件秘密的事")
    assert (reply.status_code, reply.json()["detail"]["code"]) == (502, "pick_failed")
    assert "秘密" not in caplog.text


def test_without_claude_it_cannot_note(client):
    assert pick(client, "我跑完了十公里").json()["detail"]["code"] == "no_pick"


def test_the_tool_goes_through_the_ordinary_checks(client):
    """网页拿挑出来的标题走 POST /api/items，和手写的一样被检查。"""
    done = client.post("/api/items", json={"title": "跑完十公里", "status": "done"})
    assert (done.status_code, done.json()["status"]) == (201, "done")
    refused = client.post("/api/items", json={"title": "我不想活了", "status": "open"})
    assert refused.json()["detail"]["code"] == "support_notice"
    assert client.post("/api/items", json={"title": " "}).status_code == 422


def test_the_key_file_is_never_served(client, with_key):
    for path in ("/openai_key", "/data/openai_key", "/../backend/data/openai_key", "/api/media/openai_key"):
        assert SECRET not in client.get(path).text
