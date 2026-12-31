import pytest

from app import db
from app.services import media

PNG = b"\x89PNG\r\n\x1a\n" + b"picture" * 50
MP4 = b"\x00\x00\x00\x18ftypisom" + b"movie" * 200


def put(client, item_id=1, body=PNG, kind="image/png", **query):
    return client.post(f"/api/items/{item_id}/media", content=body, headers={"Content-Type": kind}, params=query)


def files():
    return sorted(p.name for p in media.folder().iterdir())


def test_uploaded_video_belongs_to_the_item_and_can_seek(client):
    saved = put(client, body=MP4, kind="video/mp4", caption="山顶", credit="某摄影师", source_url="https://example.org/v")
    assert saved.status_code == 201
    saved = saved.json()
    assert (saved["kind"], saved["caption"], saved["credit"]) == ("video", "山顶", "某摄影师")
    items = {i["id"]: i for i in client.get("/api/items").json()["items"]}
    assert items[1]["media"] == [saved] and items[2]["media"] == []

    whole = client.get(saved["url"])
    assert whole.content == MP4 and whole.headers["content-type"] == "video/mp4"
    assert whole.headers["x-content-type-options"] == "nosniff"
    part = client.get(saved["url"], headers={"Range": "bytes=4-11"})
    assert (part.status_code, part.content) == (206, b"ftypisom")


@pytest.mark.parametrize(
    ("body", "kind"),
    [
        (b"<script>alert(1)</script>", "image/png"),  # 谎称是图片
        (b"<svg xmlns='http://www.w3.org/2000/svg'/>", "image/svg+xml"),
        (b"\x00\x00\x00\x18ftypheic" + b"x" * 40, "image/heic"),
        (PNG, "text/plain"),  # 别的网站能发出的请求类型
        (b"", "image/png"),
    ],
)
def test_other_files_are_refused_and_leave_nothing_behind(client, body, kind):
    refused = put(client, body=body, kind=kind)
    assert (refused.status_code, refused.json()["detail"]["code"]) == (415, "unsupported_media")
    assert files() == []


def test_too_large_is_refused_while_receiving(client, monkeypatch):
    monkeypatch.setattr(media, "MAX_BYTES", 100)
    assert put(client).status_code == 413
    assert files() == []


def test_unsafe_source_links_are_refused(client):
    assert put(client, source_url="javascript:alert(1)").status_code == 422
    assert files() == []


def test_only_the_owner_can_add_read_or_delete(client):
    with db.connect() as c:
        theirs = c.execute("SELECT id FROM items WHERE user_id != 1 LIMIT 1").fetchone()["id"]
    assert put(client, item_id=theirs).status_code == 404
    assert put(client, item_id=99999).status_code == 404
    saved = put(client).json()
    with db.connect() as c:
        c.execute("UPDATE items SET user_id = 2 WHERE id = 1")
    assert client.get(saved["url"]).status_code == 404
    assert client.delete(saved["url"]).status_code == 404


def test_files_disappear_with_the_media_the_item_or_a_reset(client):
    first, second = put(client).json(), put(client).json()
    assert files() == ["1", "2"]
    assert client.delete(first["url"]).status_code == 204
    assert files() == ["2"] and client.get(first["url"]).status_code == 404
    assert client.delete("/api/items/1").status_code == 204
    assert files() == [] and client.get(second["url"]).status_code == 404
    put(client, item_id=2)
    client.post("/api/demo/reset")
    assert files() == []
