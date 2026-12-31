"""扫码接微信：真的后端、真的机器人进程，假的微信。"""

import logging
import os
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

import httpx
import pytest
import uvicorn
from app.services import bots

FAKE = Path(__file__).with_name("fake_bots.py")
WX = {"platform": "weixin"}


def until(condition, seconds=10):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if found := condition():
            return found
        time.sleep(0.02)
    raise AssertionError("没有等到")


@pytest.fixture
def folder(tmp_path, monkeypatch):
    folder = tmp_path / "bots"
    folder.mkdir()
    monkeypatch.setattr(bots, "_used", {})
    monkeypatch.setattr(bots, "command", lambda: [sys.executable, "-B", str(FAKE), str(folder), f"http://127.0.0.1:{os.environ['LIFELIST_BOTS']}"])
    yield folder
    bots.stop()


@pytest.fixture
def site(folder, monkeypatch):
    """真的在一个空闲端口上开着，机器人才能找回来记事。"""
    from app.main import app

    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    monkeypatch.setenv("LIFELIST_BOTS", str(port))
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_config=None))
    thread = threading.Thread(target=server.run)
    thread.start()
    until(lambda: server.started and bots.running())
    yield f"http://127.0.0.1:{port}/api"
    server.should_exit = True
    thread.join(10)


def person(site, name):
    http = httpx.Client(base_url=site, trust_env=False)
    if name:
        http.post("/join", json={"name": name}).raise_for_status()
    return http


def titles(http):
    return [i["title"] for i in http.get("/items").json()["items"]]


def test_scanning_ties_the_phone_to_the_one_who_scanned(site, folder, caplog, capfd):
    caplog.set_level(logging.INFO)
    ming, hong, owner = person(site, "小明"), person(site, "小红"), person(site, None)
    before = titles(owner)
    assert [p["id"] for p in ming.get("/bots").json()["platforms"]] == ["weixin", "qq"]
    for http in (ming, hong):
        http.post("/bots/scan", json={"platform": "weixin"}).raise_for_status()
        shown = until(lambda http=http: (s := http.get("/bots/scan", params=WX).json())["state"] == "waiting" and s)
        assert set(shown) == {"platform", "state", "url", "note"} and shown["url"].startswith("https://liteapp.test/")
    assert ming.get("/bots/scan", params=WX).json() != hong.get("/bots/scan", params=WX).json()
    until(lambda: ming.get("/bots/scan", params=WX).json()["state"] == hong.get("/bots/scan", params=WX).json()["state"] == "done")
    until(lambda: titles(ming) and titles(hong))
    assert (titles(ming), titles(hong)) == (["跑完了第1圈"], ["跑完了第2圈"])

    owner.post("/bots/scan", json={"platform": "weixin", "guest": True}).raise_for_status()  # 给现场的人扫
    until(lambda: owner.get("/bots/scan", params={**WX, "guest": True}).json()["state"] == "done")
    until(lambda: len((folder / "sent.jsonl").read_text().splitlines()) == 3)
    owner.post("/bots/scan", json={"platform": "weixin"}).raise_for_status()  # 主人自己的
    until(lambda: "跑完了第4圈" in titles(owner))
    assert set(titles(owner)) - set(before) == {"跑完了第4圈"}
    assert (titles(ming), titles(hong)) == (["跑完了第1圈"], ["跑完了第2圈"])

    logs = caplog.text + "".join(capfd.readouterr()) + (folder / "log").read_text()
    for secret in ("SECRET", ming.cookies["lifelist_person"], hong.cookies["lifelist_person"], "liteapp", "圈"):
        assert secret not in logs, secret


def test_leaves_with_the_backend_and_comes_back_after_a_crash(site, folder):
    first = bots._process
    first.kill()
    until(lambda: bots.running() and bots._process is not first)
    child = bots._process
    person(site, "小明").post("/bots/scan", json={"platform": "weixin"}).raise_for_status()
    until((folder / "weixin.json").exists)
    time.sleep(0.2)
    bots.stop()
    assert child.poll() == 0 and (folder / "bye").exists()


def test_goes_away_even_if_the_backend_is_killed(folder):
    """后端来不及收拾就没了：管道一断，机器人自己走。"""
    script = f"import subprocess,sys,time; p=subprocess.Popen({[sys.executable, '-B', str(FAKE), str(folder), 'http://127.0.0.1:9']!r}, stdin=subprocess.PIPE); print(p.pid, flush=True); time.sleep(60)"
    parent = subprocess.Popen([sys.executable, "-c", script], stdout=subprocess.PIPE, text=True)
    child = int(parent.stdout.readline())
    until((folder / "channels.db").exists)
    parent.kill()
    parent.wait()

    def gone():
        try:
            os.kill(child, 0)
        except ProcessLookupError:
            return True

    until(gone)


def test_only_one_at_a_time(folder, monkeypatch):
    monkeypatch.setenv("LIFELIST_BOTS", "9")
    bots.start()
    until((folder / "channels.db").exists)
    again = subprocess.run(bots.command(), stdin=subprocess.DEVNULL, capture_output=True, timeout=20)
    assert again.returncode == bots.TAKEN


def test_without_bots_everything_else_is_the_same(client):
    assert client.get("/api/bots").json() == {"platforms": []}
    refused = client.post("/api/bots/scan", json={"platform": "weixin"})
    assert (refused.status_code, refused.json()["detail"]["code"]) == (503, "no_bots")
    assert client.post("/api/items", json={"title": "学会游泳"}).status_code == 201


def test_who_may_ask_for_a_code(client, monkeypatch):
    asked = []
    monkeypatch.setattr(bots, "_used", {})
    monkeypatch.setattr(bots, "running", lambda: True)
    monkeypatch.setattr(bots, "_ask", lambda **question: asked.append(question) or {"state": "loading"})
    stranger = {"X-LifeList-Person": "没有这个人".encode().hex()}
    assert client.get("/api/bots", headers=stranger).json() == {"platforms": []}
    for call in (
        lambda h: client.post("/api/bots/scan", json={"platform": "weixin"}, headers=h),
        lambda h: client.get("/api/bots/scan", params=WX, headers=h),
        lambda h: client.post("/api/bots/scan/digits", json={**WX, "digits": "42"}, headers=h),
    ):
        assert call(stranger).status_code == 401
        assert call({"X-LifeList-Person": "owner"}).status_code == 401  # 不能冒充主人
    assert asked == []

    guest = client.post("/api/join", json={"name": "小明"}).json()
    assert client.post("/api/bots/scan", json={"platform": "weixin", "guest": True}).status_code == 403
    assert client.post("/api/bots/scan", json={"platform": "telegram"}).status_code == 422
    assert client.post("/api/bots/scan", data={"platform": "weixin"}).status_code == 422  # 别的网站发得出的表单不算
    assert client.post("/api/bots/scan", json={"platform": "qq"}).status_code == 200
    assert (asked[-1]["who"], asked[-1]["token"]) == (f"{guest['user']['id']}-qq", guest["token"])
    codes = [client.post("/api/bots/scan", json={"platform": "qq"}).status_code for _ in range(10)]
    assert codes == [200] * 9 + [429]
    assert client.post("/api/bots/scan", json=WX).status_code == 200  # 两个平台各算各的
