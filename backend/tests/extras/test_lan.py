import pytest

from app.hosts import allowed


@pytest.mark.parametrize("host", ["127.0.0.1:8000", "localhost", "localhost:8000"])
def test_this_computer_is_always_welcome(host, monkeypatch):
    for mode in ("0", "1"):
        monkeypatch.setenv("LIFELIST_LAN", mode)
        assert allowed(host)


@pytest.mark.parametrize("host", ["192.168.1.8:8000", "10.0.0.2", "172.20.10.2:8000", "169.254.3.4", "my-mac.local:8000", "My-Mac.local."])
def test_the_same_wifi_only_works_in_lan_mode(host, monkeypatch):
    monkeypatch.setenv("LIFELIST_LAN", "0")
    assert not allowed(host)
    monkeypatch.setenv("LIFELIST_LAN", "1")
    assert allowed(host)


@pytest.mark.parametrize("host", ["", "evil.example", "8.8.8.8", "evil.local.example", "192.168.1.8.example.com"])
def test_other_names_are_refused_even_in_lan_mode(host, monkeypatch, client):
    monkeypatch.setenv("LIFELIST_LAN", "1")
    assert not allowed(host)
    assert client.get("/api/health", headers={"Host": host}).status_code == 400


def test_the_app_can_tell_which_computer_it_found(client):
    first = client.get("/api/health").json()
    assert first["service"] == "lifelist" and len(first["id"]) == 16
    assert client.get("/api/health").json() == first
