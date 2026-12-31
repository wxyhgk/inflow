import pytest

from app.services.scenes import CATALOG, read_scene


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("第一次一个人爬上了山顶", {"icon": "hike", "people": "alone", "mood": "proud", "time": None}),
        ("和老朋友在泉州看了日落", {"icon": "city", "people": "two", "time": "dusk"}),
        ("全家冒着大雪吃了一顿饭", {"icon": "cook", "people": "group", "weather": "snow"}),
        ("发了一会儿呆", {"icon": "sprout", "people": None, "weather": None}),
    ],
)
def test_scene_only_reports_what_was_said(text, expected):
    assert expected.items() <= read_scene(text).items()


def test_every_icon_is_drawn_and_reachable():
    from app import config

    for icon in CATALOG:
        assert (config.ROOT / "frontend/src/icons/art" / f"{icon['key']}.svg").is_file()
        assert icon["key"] == "sprout" or icon["words"]


def test_items_carry_their_scene_and_it_follows_the_title(client):
    item = client.post("/api/items", json={"title": "跑完十公里", "status": "done"}).json()
    assert item["scene"]["icon"] == "run"
    item = client.patch(f"/api/items/{item['id']}", json={"title": "养了一只猫"}).json()
    assert item["scene"]["icon"] == "pet"
