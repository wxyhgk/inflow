import io
import time
import wave

import pytest
from fastapi.testclient import TestClient

from app import board, config, db
from app.services import needs, voice


@pytest.fixture
def web(client):
    return client


@pytest.fixture
def esp(web):
    board._answered.clear()
    with TestClient(board.app, headers={"Authorization": f"Bearer {board.token()}"}) as c:
        yield c


def wav(rate=16_000, channels=1, seconds=0.2):
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"\x01\x00" * int(rate * channels * seconds))
    return out.getvalue()


def press(esp, kind, text=None):
    reply = esp.post("/board/events", json={"kind": kind, "text": text})
    assert reply.status_code == 200, reply.text
    return reply.json()


def done(web):
    return [i["title"] for i in web.get("/api/items", params={"status": "done"}).json()["items"]]


@pytest.mark.parametrize("header", [None, "", "Bearer", "Bearer wrong", "Bearer 错"])
@pytest.mark.parametrize(
    ("method", "path"),
    [("GET", "/board/state"), ("GET", "/board/screen"), ("POST", "/board/events"), ("POST", "/board/voice")],
)
def test_nothing_works_without_the_pairing_key(esp, header, method, path):
    headers = {"Authorization": (header or "").encode()}
    assert esp.request(method, path, headers=headers).status_code == 401


def test_the_key_is_kept_private_and_stable():
    path = config.db_path().parent / "board_token"
    assert board.token() == board.token() == path.read_text()
    assert path.stat().st_mode & 0o777 == 0o600 and len(board.token()) == 32


@pytest.mark.parametrize("path", ["/api/items", "/api/device", "/api/demo/reset", "/docs", "/openapi.json", "/"])
def test_the_web_api_is_not_exposed_to_the_network(esp, path):
    assert esp.get(path).status_code == 404


def test_a_moment_lights_a_lamp_without_showing_the_words(esp, web):
    lit = press(esp, "moment", "跑完十公里。")
    assert (lit["spoken"], lit["icon"], lit["changed"]) == ("一盏灯亮了。", "run", True)
    assert "跑完" not in str(lit)
    assert "跑完十公里" in done(web)
    press(esp, "raise")
    assert press(esp, "moment", "养了一只猫")["spoken"] == "一盏灯亮了：养了一只猫"


def test_a_call_for_help_is_never_a_lamp_and_stays_private(esp, web):
    before = done(web)
    reply = press(esp, "moment", "我不想活了")
    assert reply["icon"] is None and not reply["changed"] and reply["spoken"] != needs.SUPPORT_NOTICE
    assert done(web) == before


def test_resending_after_a_lost_reply_does_not_repeat_it(esp, web):
    body = {"kind": "moment", "text": "跑完十公里"}
    first, again = (esp.post("/board/events", json=body, headers={"X-Request-Id": "a1"}).json() for _ in range(2))
    assert first == again and done(web).count("跑完十公里") == 1
    esp.post("/board/events", json=body, headers={"X-Request-Id": "a2"})
    assert done(web).count("跑完十公里") == 2


def test_a_failed_request_can_be_sent_again(esp, web, monkeypatch):
    headers = {"X-Request-Id": "b1"}
    assert esp.post("/board/voice", content=wav(), headers=headers).status_code == 501
    monkeypatch.setattr(voice, "transcribe", lambda pcm: "跑完十公里")
    assert esp.post("/board/voice", content=wav(), headers=headers).json()["icon"] == "run"
    assert done(web).count("跑完十公里") == 1


def test_muted_board_records_nothing(esp, web):
    before = done(web)
    press(esp, "mute")
    assert "静音" in press(esp, "moment", "跑完十公里")["spoken"]
    assert done(web) == before


def test_state_returns_at_once_when_different_and_waits_when_the_same(esp):
    now = esp.get("/board/state").json()
    assert set(now) == {"rev", "page", "shielded", "muted", "screen"}
    assert esp.get("/board/state", params={"seen": "old", "wait": 25}).json() == now
    start = time.monotonic()
    again = esp.get("/board/state", params={"seen": now["rev"], "wait": 0.6}).json()
    assert time.monotonic() - start >= 0.5 and again["page"] == now["page"]
    assert esp.get("/board/state", params={"wait": 26}).status_code == 422


def test_recording_goes_through_the_same_path_once_a_transcriber_exists(esp, web, monkeypatch):
    assert esp.post("/board/voice", content=wav()).json()["detail"]["code"] == "no_transcriber"
    heard = []
    monkeypatch.setattr(voice, "transcribe", lambda pcm: heard.append(len(pcm)) or "在海边看了日落")
    lit = esp.post("/board/voice", content=wav())
    assert lit.status_code == 200 and lit.json()["icon"] == "sea" and heard == [6400]
    assert "在海边看了日落" in done(web)


@pytest.mark.parametrize(
    ("body", "status", "code"),
    [
        (b"not audio", 415, "bad_audio"),
        (b"", 415, "bad_audio"),
        (wav(rate=44_100), 415, "bad_audio"),
        (wav(channels=2), 415, "bad_audio"),
        (wav(seconds=0), 422, "empty_audio"),
        (wav(seconds=61), 413, "too_long"),
    ],
)
def test_bad_recordings_are_refused(esp, body, status, code):
    reply = esp.post("/board/voice", content=body)
    assert (reply.status_code, reply.json()["detail"]["code"]) == (status, code)


def in_pieces(body, length):
    """边录边传：文件头里的长度是假的，正文分成小段，请求也不说总共多长。"""
    yield body[:4] + length + body[8:40] + length
    for at in range(44, len(body), 3000):  # 不和采样对齐也要能收
        yield body[at : at + 3000]


@pytest.mark.parametrize("length", [b"\xff" * 4, b"\0" * 4])
def test_a_recording_can_be_sent_while_it_is_still_being_made(esp, web, monkeypatch, length):
    heard = []
    monkeypatch.setattr(voice, "transcribe", lambda pcm: heard.append(pcm) or "在海边看了日落")
    assert esp.post("/board/voice", content=in_pieces(wav(seconds=1), length)).json()["icon"] == "sea"
    assert heard == [wav(seconds=1)[44:]] and "在海边看了日落" in done(web)


def test_an_endless_recording_is_stopped_and_an_empty_one_is_refused(esp):
    reply = esp.post("/board/voice", content=in_pieces(wav(seconds=61), b"\xff" * 4))
    assert (reply.status_code, reply.json()["detail"]["code"]) == (413, "too_long")
    reply = esp.post("/board/voice", content=in_pieces(wav(seconds=0), b"\0" * 4))
    assert (reply.status_code, reply.json()["detail"]["code"]) == (422, "empty_audio")


def test_board_waits_for_the_web_service_to_prepare_data():
    with TestClient(board.app, headers={"Authorization": f"Bearer {board.token()}"}) as alone:
        assert alone.get("/board/state").status_code == 503
    with db.connect() as c:
        assert db.is_empty(c)
