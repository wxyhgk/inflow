"""我的链接：在哪台设备上打开都是同一个人；猜不出来，也不进日志。"""

import logging
import threading
import time
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
import uvicorn
from app import hosts
from app.main import app
from app.services import mylink
from fastapi.testclient import TestClient

from live import add


@pytest.fixture(autouse=True)
def lan(client, monkeypatch):
    monkeypatch.setenv("LIFELIST_LAN", "1")
    monkeypatch.setattr(hosts, "address", lambda: "192.168.1.8")
    monkeypatch.setattr(mylink, "_wrong", {})


def device(n=30):
    return TestClient(app, client=(f"192.168.1.{n}", 5000))


def mac():
    return TestClient(app, client=("127.0.0.1", 5000))


def link(browser):
    return browser.get("/api/mylink").json()


def go(browser, given, **more):
    return browser.post("/api/mylink", json={"id": given, **more})


def titles(browser):
    return [i["title"] for i in browser.get("/api/items").json()["items"]]


def test_two_devices_are_one_person(join):
    ming, hong, pad = join("小明"), join("小红"), device()
    found = link(ming)
    assert found["url"].startswith("http://192.168.1.8:") and found["id"].startswith("小明-")
    assert parse_qs(urlsplit(found["url"]).query) == {"id": [found["id"]]} and found["url"].isascii()
    assert link(ming) == found and ming.token not in str(found)  # 固定的，也不是令牌
    assert pad.get("/api/me").status_code == 401
    opened = go(pad, found["id"])
    assert list(opened.json()) == ["user"] and "httponly" in opened.headers["set-cookie"].lower()
    add(pad, "学会游泳")
    add(ming, "跑完五公里")
    assert pad.get("/api/me").json()["id"] == ming.id
    assert titles(pad) == titles(ming) and len(titles(ming)) == 2
    assert titles(hong) == [] and link(hong)["id"] != found["id"]
    assert link(pad) == found
    assert go(device(31), found["id"]).status_code == 200  # 能用很多次


def test_a_new_name_keeps_the_list_and_the_old_link(join):
    ming, pad = join("小明"), device()
    add(ming, "学会游泳")
    old = link(ming)["id"]
    assert ming.patch("/api/me", json={"name": " 大明 "}).json()["display_name"] == "大明"
    assert ming.get("/api/me").json()["id"] == ming.id and titles(ming) == ["学会游泳"]
    assert link(ming)["id"] == old.replace("小明", "大明")
    for given in (old, old.split("-")[1].upper(), f"随便-{old.split('-')[1]}"):
        assert go(pad, given).json()["user"]["display_name"] == "大明"


def test_only_your_own_name(client, join):
    ming, hong = join("小明"), join("小红")
    assert ming.patch("/api/me", json={"name": "大明", "id": hong.id}).status_code == 422
    assert hong.get("/api/me").json()["display_name"] == "小红"
    for bad in ("", "  ", "一二三四五六七八九十一二三"):
        assert ming.patch("/api/me", json={"name": bad}).status_code == 422
    assert mac().patch("/api/me", json={"name": "别人"}).status_code == 403
    assert device().patch("/api/me", json={"name": "别人"}).status_code == 401


def test_guessing_is_limited_and_says_the_same_thing(join):
    good, stranger = link(join("小明"))["id"], device()
    bads = ["", "小明", good[:-1], "小明-1", *["小明-aaaaaaa" + c for c in "bcdefg"]]
    assert {go(stranger, bad).json()["detail"]["message"] for bad in bads} == {"这个链接用不了。"}
    blocked = go(stranger, good)
    assert (blocked.status_code, blocked.json()["detail"]["message"]) == (429, "这个链接用不了。")
    assert go(device(31), good).status_code == 200  # 只拦那一台


def test_asks_before_becoming_someone_else(client, join):
    ming, hong = link(join("小明"))["id"], join("小红")
    asked = go(hong, ming)
    assert (asked.status_code, asked.json()["detail"]["code"]) == (409, "someone_else")
    assert "小红" in asked.json()["detail"]["message"] and "set-cookie" not in asked.headers
    assert hong.get("/api/me").json()["display_name"] == "小红"
    assert go(hong, ming, switch=True).status_code == 200
    assert hong.get("/api/me").json()["display_name"] == "小明"

    here = mac()
    owner = here.get("/api/me").json()
    assert owner["owner"] and go(here, ming).status_code == 409 and here.get("/api/me").json() == owner
    go(here, ming, switch=True)
    assert here.get("/api/me").json()["display_name"] == "小明" and link(here)["borrowed"]
    assert here.delete("/api/mylink").status_code == 204
    assert here.get("/api/me").json() == owner and not link(here)["borrowed"]


def test_the_owner_on_another_device_is_still_not_this_computer(client):
    here, pad = mac(), device()
    assert go(pad, link(here)["id"]).status_code == 200
    assert pad.get("/api/me").json()["id"] == here.get("/api/me").json()["id"] and titles(pad) == titles(here)
    refused = [pad.get("/api/mylink"), pad.get("/api/door"), pad.post("/api/demo/reset"), pad.delete("/api/mylink")]
    assert [r.status_code for r in refused] == [403] * 4  # 主人的链接也只在这台电脑上看
    assert here.get("/api/door").status_code == 200


def test_gone_after_leaving_or_reset(client, join):
    ming, hong = join("小明"), join("小红")
    pad, one, two = device(), link(ming)["id"], link(hong)["id"]
    go(pad, one)
    ming.delete("/api/me")
    assert pad.get("/api/me").status_code == 401 and go(pad, one).status_code == 404
    mac().post("/api/demo/reset")
    assert go(pad, two).status_code == 404


def test_no_address_without_the_lan(client, monkeypatch):
    monkeypatch.setenv("LIFELIST_LAN", "0")
    assert client.get("/api/mylink").json()["url"] is None


def test_opening_the_page_changes_nothing_and_is_not_logged(join, caplog):
    """真的开一个服务：访问日志是 uvicorn 写的。"""
    found = link(join("小明"))
    caplog.set_level(logging.DEBUG)
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=0, log_config=None))
    thread = threading.Thread(target=server.run)
    thread.start()
    while not server.started:
        time.sleep(0.01)
    port = server.servers[0].sockets[0].getsockname()[1]
    logs = [logging.getLogger(name) for name in ("httpx", "httpcore")]  # 这是测试自己的客户端
    for log in logs:
        log.setLevel(logging.WARNING)
    with httpx.Client(base_url=f"http://127.0.0.1:{port}", trust_env=False) as http:
        for _ in range(3):
            assert "set-cookie" not in http.get("/?" + urlsplit(found["url"]).query).headers
        http.post("/api/mylink", json={"id": found["id"], "switch": True}).raise_for_status()
        token = http.cookies["lifelist_person"]
    for log in logs:
        log.setLevel(logging.NOTSET)
    server.should_exit = True
    thread.join(10)
    access = [r.getMessage() for r in caplog.records if r.name == "uvicorn.access"]
    assert sum("/?…" in line for line in access) == 3 and any("/api/mylink" in line for line in access)
    assert found["id"].split("-")[1] not in caplog.text and token not in caplog.text
