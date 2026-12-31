"""现场的几个人：join("名字") 给出各自的浏览器。"""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import people


@pytest.fixture
def join(client, monkeypatch):
    """每个人一个浏览器，都不在这台电脑上。"""
    monkeypatch.setenv("LIFELIST_LAN", "1")
    monkeypatch.setattr(people, "_seen", {})

    def enter(name):
        browser = TestClient(app, client=("192.168.1.20", 5000))
        joined = browser.post("/api/join", json={"name": name})
        assert joined.status_code == 201
        browser.id = joined.json()["user"]["id"]
        browser.token = joined.json()["token"]
        return browser

    return enter
