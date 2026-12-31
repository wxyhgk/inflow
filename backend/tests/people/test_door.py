"""后台页：入口地址和进来的人，只给这台电脑的主人看。"""

from types import SimpleNamespace

from fastapi.testclient import TestClient

from app import hosts
from app.main import app
from live import add


def test_the_owner_sees_the_address_and_who_came_in(client, join, monkeypatch):
    monkeypatch.setattr(hosts, "address", lambda: "192.168.1.8")
    a, b = join("小满"), join("阿川")
    add(a, "跑完十公里", done=True)
    seen = TestClient(app, client=("127.0.0.1", 5000)).get("/api/door")
    assert seen.json()["url"].startswith("http://192.168.1.8:")
    assert [(p["user"]["display_name"], p["count"], p["here"]) for p in seen.json()["people"]] == [("阿川", 0, True), ("小满", 1, True)]
    assert "十公里" not in seen.text and "token" not in seen.text


def test_guests_cannot_open_it(join):
    assert join("小满").get("/api/door").status_code == 403


def test_no_address_when_the_door_is_closed(client, monkeypatch):
    monkeypatch.setenv("LIFELIST_LAN", "0")
    assert client.get("/api/door").json() == {"url": None, "people": []}


def test_the_address_skips_vpn_and_other_virtual_cards(monkeypatch):
    cards = {"lo0": "127.0.0.1", "utun4": "100.65.16.126", "en5": "", "en0": "172.16.22.96"}
    monkeypatch.setenv("LIFELIST_LAN", "1")
    monkeypatch.setattr(hosts.socket, "if_nameindex", lambda: list(enumerate(cards)))
    monkeypatch.setattr(hosts.subprocess, "run", lambda args, **_: SimpleNamespace(stdout=cards[args[-1]] + "\n"))
    assert hosts.address() == "172.16.22.96"
