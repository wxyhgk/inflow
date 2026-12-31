"""网页服务、开发板入口、模拟板子三个进程一起跑：两边互通，而且网页不会被开到局域网。"""

import subprocess
import sys
import threading
import wave

import httpx
from service import ROOT, running, until, workspace

sys.path.insert(0, str(ROOT / "board"))
from fake_board import Board, png  # noqa: E402

with workspace() as env, running(env) as web, running(env, "--board", "--host", "127.0.0.1") as gate:
    token = (ROOT.__class__(env["LIFELIST_DB"]).parent / "board_token").read_text()
    board, screens = Board(gate, token), []
    threading.Thread(target=board.watch, args=(lambda s: screens.append(s["page"]),), daemon=True).start()

    board.press("抬起")
    assert board.press("跑完十公里")["icon"] == "run"
    titles = [i["title"] for i in httpx.get(web + "/api/items", trust_env=False).json()["items"]]
    assert "跑完十公里" in titles
    print("✓ 板子说一件事，网页就有")

    httpx.post(web + "/api/device/events", json={"kind": "swipe_left"}, trust_env=False).raise_for_status()
    until(lambda: screens and screens[-1] == "items", "板子跟着网页翻页")
    print("✓ 网页一操作，圆屏就刷新")

    pixels = board.screen()
    assert len(pixels) == 240 * 320 * 2 and png(pixels).startswith(b"\x89PNG")
    print("✓ 整屏画好送到板子")

    quiet = str(ROOT.__class__(env["LIFELIST_DB"]).parent / "quiet.wav")
    with wave.open(quiet, "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(16_000)
        w.writeframes(bytes(32_000))
    try:
        assert "没有听清" in board.speak(quiet)["spoken"]
    except OSError as error:  # 这台电脑没有语音识别模型
        assert "语音识别" in str(error)
    print("✓ 录音可以边录边传")

    assert httpx.get(gate + "/api/items", trust_env=False).status_code == 404
    refused = subprocess.run([sys.executable, str(ROOT / "run.py"), "--host", "0.0.0.0"], env=env, capture_output=True)
    assert refused.returncode == 2
    print("✓ 网页接口不会开到局域网")
