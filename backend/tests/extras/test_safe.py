import stat
import subprocess

from app import hosts, safe


def test_the_certificate_names_this_address_and_is_kept_private(tmp_path, monkeypatch):
    monkeypatch.setenv("LIFELIST_DB", str(tmp_path / "x.db"))
    cert, key = safe.certificate("192.168.1.8")
    shown = subprocess.run(["openssl", "x509", "-noout", "-text", "-in", str(cert)], capture_output=True, text=True).stdout
    assert "192.168.1.8" in shown
    assert stat.S_IMODE(key.stat().st_mode) == 0o600
    before = cert.read_bytes()
    assert safe.certificate("192.168.1.8")[0].read_bytes() == before
    assert safe.certificate("10.0.0.2")[0] != cert


def test_the_page_learns_where_the_microphone_works(client, monkeypatch):
    monkeypatch.delenv("LIFELIST_SAFE_PORT", raising=False)
    assert client.get("/api/health").json()["mic_port"] is None
    monkeypatch.setenv("LIFELIST_SAFE_PORT", "8443")
    assert client.get("/api/health").json()["mic_port"] == 8443


def test_codes_always_lead_to_the_plain_entrance(monkeypatch):
    monkeypatch.setenv("LIFELIST_LAN", "1")
    monkeypatch.setenv("LIFELIST_PORT", "8000")
    monkeypatch.setattr(hosts, "address", lambda: "192.168.1.8")
    assert hosts.lan_url(8443) == "http://192.168.1.8:8000"
