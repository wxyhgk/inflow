"""画好的整屏：大小和字节顺序对得上板子，遮挡时不漏私人内容，字放得下。"""

import re
import struct
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import board, pen
from app.services import board_screen, device, needs

pytestmark = pytest.mark.skipif(not pen.available(), reason="画图用的是 macOS 自带的功能")


@pytest.fixture
def esp(client):
    board._answered.clear()
    with TestClient(board.app, headers={"Authorization": f"Bearer {board.token()}"}) as c:
        yield c


@pytest.fixture
def drawn(monkeypatch):
    """记下每次交给画图模块的东西。"""
    calls, real = [], board_screen.draw
    monkeypatch.setattr(board_screen, "draw", lambda *a: calls.append(a) or real(*a))
    return calls


def press(esp, kind, text=None, request_id=""):
    reply = esp.post("/board/events", json={"kind": kind, "text": text}, headers={"X-Request-Id": request_id})
    assert reply.status_code == 200, reply.text
    return reply.json()


def test_a_whole_screen_in_the_order_the_panel_wants(esp):
    state = esp.get("/board/state").json()
    reply = esp.get("/board/screen", params={"rev": state["rev"]})
    assert reply.status_code == 200 and reply.headers["x-rev"] == state["rev"]
    assert len(reply.content) == 240 * 320 * 2 == int(reply.headers["content-length"])
    assert reply.content[:2] == b"\0\0"  # 圆角外面是黑的
    assert reply.content[120 * 2 : 120 * 2 + 2] != b"\0\0"


def test_low_byte_first():
    pixels = bytes([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 201, 40, 255])
    assert struct.unpack("<4H", board_screen.rgb565(pixels)) == (0xF800, 0x07E0, 0x001F, 0xFE45)


def test_an_old_rev_still_gets_the_latest(esp):
    old = esp.get("/board/state").json()["rev"]
    now = press(esp, "swipe_left")["rev"]
    assert esp.get("/board/screen", params={"rev": old}).headers["x-rev"] == now != old


def test_covered_screens_never_get_anything_private(esp, client, drawn):
    before = esp.get("/board/screen").content
    client.post("/api/items", json={"title": "只有我知道的事", "status": "done"})
    assert esp.get("/board/screen").content == before
    for _ in device.PAGES:
        press(esp, "swipe_left")
        assert esp.get("/board/screen").status_code == 200
    assert all(state["shielded"] and grown == [] for state, grown, *_ in drawn)
    assert "只有我知道的事" not in str(drawn)


def test_the_painter_itself_refuses_to_draw_lamps_when_covered(esp):
    state = esp.get("/board/state").json()
    assert board_screen.draw(state, ["秘密"]) == board_screen.draw(state, [])


def test_a_new_lamp_redraws_the_open_home(esp, client, drawn):
    before = press(esp, "raise")["rev"]
    client.post("/api/items", json={"title": "学会了自由泳", "status": "done"})
    assert esp.get("/board/state").json()["rev"] != before
    esp.get("/board/screen")
    assert drawn[-1][1][0] == "学会了自由泳"


def test_the_answer_is_drawn_until_it_is_covered(esp, drawn):
    press(esp, "raise")
    press(esp, "moment", "跑完十公里", "r1")
    esp.get("/board/screen", params={"said": "r1"})
    assert drawn[-1][2:] == ("一盏灯亮了：跑完十公里", True)
    press(esp, "lower")
    esp.get("/board/screen", params={"said": "r1"})
    assert drawn[-1][2] is None and "跑完十公里" not in str(drawn[-1])
    press(esp, "moment", "跑完十公里", "r2")
    esp.get("/board/screen", params={"said": "r2"})
    assert drawn[-1][2:] == ("一盏灯亮了。", True)
    esp.get("/board/screen", params={"said": "没有这一次"})
    assert drawn[-1][2] is None


def test_the_support_notice_is_never_cut_short(monkeypatch):
    written = []
    real = pen.Pen.text
    monkeypatch.setattr(pen.Pen, "text", lambda self, text, *a, **k: written.append(text) or real(self, text, *a, **k))
    state = {"page": "clock", "shielded": False, "muted": False, "screen": {}}
    board_screen.draw(state, [], needs.SUPPORT_NOTICE)
    assert "".join(written).replace(" ", "") == needs.SUPPORT_NOTICE.replace(" ", "")


def test_hints_talk_about_keys_not_gestures():
    source = Path(device.__file__).read_text(encoding="utf-8")
    hints = {h for h in re.findall(r'"([^"\n]*)"', source) if re.match(r"(单击|双击|左滑|右滑|左右滑|抬起查看)", h)}
    assert len(hints) >= 8
    for hint in hints:
        assert not re.search("单击|双击|滑|抬起", board_screen.hint_for_keys(hint))
    assert board_screen.hint_for_keys("单击下一条 双击探索") == "按 OK 看下一条"


def test_strange_words_do_not_break_the_picture():
    for body in ("", "😀" * 36, "a" * 36, "\0\n\t坏", "\ud800"):
        screen = {"title": body[:10], "body": body, "hint": "", "index": 0, "count": 0}
        for page in device.PAGES:
            for shielded in (True, False):
                state = {"page": page, "shielded": shielded, "muted": True, "screen": screen}
                assert len(board_screen.draw(state, [body, body], None)) == 153600
        assert len(board_screen.draw(state, [], body)) == 153600


def test_without_macos_it_says_so(esp, monkeypatch):
    monkeypatch.setattr(board_screen, "available", lambda: False)
    reply = esp.get("/board/screen")
    assert (reply.status_code, reply.json()["detail"]["code"]) == (501, "no_painter")
