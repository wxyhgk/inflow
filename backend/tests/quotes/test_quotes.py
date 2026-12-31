import re
from collections import Counter

import pytest

from app import db
from app.catalog import NEEDS
from app.services import items, quotes, scenes

ICONS = {icon["key"] for icon in scenes.CATALOG}
REQUIRED = {"id", "text", "author", "era", "work", "verified", "needs", "icons", "moods", "kind"}
OPTIONAL = {"origin", "translation", "source_url", "words", "strict", "year"}


def pick(title, kind="regret", need=None, seen=()):
    return quotes.pick(title, scenes.read_scene(title)["icon"], need, kind, seen)


@pytest.fixture
def add(client):
    def create(title, **fields):
        made = client.post("/api/items", json={"title": title, **fields})
        assert made.status_code == 201
        return made.json()["id"]

    return create


@pytest.fixture
def ask(client):
    def get(item_id, skip=""):
        found = client.get(f"/api/items/{item_id}/quote", params={"skip": skip} if skip else {})
        assert found.status_code == 200
        return found.json()["quote"]

    return get


@pytest.fixture
def database(client):
    c = db.connect()
    yield c
    c.close()


# 句库


@pytest.mark.parametrize("quote", quotes.ROWS, ids=lambda q: q["id"])
def test_every_quote_is_complete_and_uses_known_values(quote):
    assert REQUIRED <= quote.keys() <= REQUIRED | OPTIONAL
    assert quote["text"].strip() and quote["author"].strip() and quote["work"].strip()
    assert len(quote["text"]) <= 60
    assert quote["needs"] and set(quote["needs"]) <= NEEDS.keys()
    assert set(quote["icons"]) <= ICONS
    assert quote["moods"] and set(quote["moods"]) <= quotes.MOODS.keys()
    assert quote["kind"] in quotes.KINDS
    if "origin" in quote:
        assert quote["translation"] == "本项目自译"
    if quote.get("strict"):
        assert quote["words"]


@pytest.mark.parametrize("quote", quotes.ROWS, ids=lambda q: q["id"])
def test_a_named_author_needs_a_source(quote):
    if quote["verified"]:
        assert quote["source_url"].startswith("https://")
    else:
        assert quote["author"] == "网传" and "source_url" not in quote


def test_nothing_is_listed_twice():
    assert len({q["id"] for q in quotes.ROWS}) == len(quotes.ROWS)
    texts = Counter(re.sub(r"\W", "", q["text"]) for q in quotes.ROWS)
    assert max(texts.values()) == 1


# 挑选


@pytest.mark.parametrize("title", ["不想活了", "我想死", "活着没意思"])
def test_no_quote_when_someone_needs_support(title):
    for kind in ("regret", "done", "wish"):
        assert pick(title, kind) is None


@pytest.mark.parametrize("title", ["妈妈确诊了癌症", "流产了", "被骗光了积蓄", "爷爷突然走了", "小狗走失了"])
def test_no_quote_when_words_would_feel_light(title):
    assert pick(title) is None


@pytest.mark.parametrize("title", ["没见到外婆最后一面", "爷爷去世了，没来得及道别", "给奶奶扫墓", "他死了，我没有哭"])
def test_a_loss_only_gets_a_line_that_stays_with_it(title):
    for kind in ("regret", "done"):
        found = pick(title, kind)
        assert found is None or "grief" in found["moods"]


def test_grief_lines_never_reach_other_moments():
    for title in ("没去看海", "没和朋友聚一次", "没学会游泳", "好想念从前"):
        for quote in quotes.candidates(title, scenes.read_scene(title)["icon"], None, "regret"):
            assert set(quote["moods"]) != {"grief"}


def test_kind_and_named_subjects_are_respected():
    for title, kind in (("没登顶泰山", "regret"), ("爬上了泰山", "done"), ("想去爬山", "wish"), ("养了一只猫", "done")):
        found = quotes.candidates(title, scenes.read_scene(title)["icon"], None, kind)
        assert found
        for quote in found:
            assert not quote.get("strict") or any(word in title for word in quote["words"])
            if kind == "wish":
                assert "regret" not in quote["moods"]
            else:
                assert quote["kind"] in (kind, "both")


def test_nothing_fitting_means_no_quote():
    assert pick("修好了水龙头", "done") is None


def test_same_moment_same_quote_and_seen_ones_are_skipped():
    first = pick("没学会游泳")
    assert first == pick("没学会游泳")
    seen = []
    while found := pick("没学会游泳", seen=seen):
        assert found["id"] not in seen
        seen.append(found["id"])
    assert seen[0] == first["id"] and len(seen) > 3


def test_a_model_can_only_choose_a_number(monkeypatch):
    title = "没学会游泳"
    shortlist = quotes.candidates(title, "swim", None, "regret")[: quotes.SHORTLIST]
    monkeypatch.setattr(quotes, "rank", lambda candidates, title: 1)
    assert pick(title) == shortlist[1]
    for nonsense in (None, -1, 99, "名人说：加油", {"text": "编的"}):
        monkeypatch.setattr(quotes, "rank", lambda candidates, title: nonsense)
        assert pick(title) is None


# 接口


def test_the_route_is_stable_and_skips(add, ask):
    item_id = add("没学会游泳", regret_level=2)
    first = ask(item_id)
    assert first == ask(item_id)
    assert {"id", "text", "author", "work", "verified"} <= first.keys()
    assert not {"words", "strict", "moods"} & first.keys()
    second = ask(item_id, first["id"])
    assert second["id"] != first["id"]
    assert ask(item_id, f"{first['id']}, {second['id']}")["id"] not in (first["id"], second["id"])


def test_the_note_can_silence_the_quote(add, ask):
    assert ask(add("没学会游泳", regret_level=2, note="那年妈妈确诊了癌症")) is None


def test_an_exploration_that_asked_for_support_silences_the_quote(add, ask, database):
    item_id = add("没学会游泳", regret_level=2)
    assert ask(item_id)
    database.execute(
        "INSERT INTO explorations (user_id, item_id, support_flag, created_at, updated_at) SELECT user_id, id, 1, '', '' FROM items WHERE id = ?",
        (item_id,),
    )
    database.commit()
    assert ask(item_id) is None


def test_only_my_own_moments(client, database):
    me = database.execute("SELECT id FROM users WHERE is_me = 1").fetchone()["id"]
    other = database.execute("SELECT id FROM users WHERE id != ?", (me,)).fetchone()["id"]
    theirs = items.create_item(database, other, "没学会游泳", regret_level=2)
    database.commit()
    assert client.get(f"/api/items/{theirs['id']}/quote").status_code == 404
    assert client.get("/api/items/999999/quote").status_code == 404


# 今年还有好些没做


def test_there_are_plenty_of_lines_for_an_unfinished_year():
    assert len(quotes.YEAR) >= 80
    for quote in quotes.YEAR:
        assert set(quote["moods"]) & {"courage", "new_start", "joy", "calm", "humor"} and "grief" not in quote["moods"]


def test_many_unfinished_things_get_one_line_a_day(client, add, monkeypatch):
    today = lambda: client.get("/api/quotes/today").json()["quote"]
    client.post("/api/privacy/reset")
    for item in client.get("/api/items").json()["items"]:
        client.delete(f"/api/items/{item['id']}")
    add("学会游泳"), add("去看海")
    assert today() is None  # 只剩两件，不用打气
    add("学一首吉他曲")
    first = today()
    assert first["author"] and len(first["text"]) <= quotes.SHORT and not {"moods", "year"} & first.keys()
    assert today() == first
    days = set()
    for day in range(1, 15):
        monkeypatch.setenv("LIFELIST_TODAY", f"2027-01-{day:02}")
        days.add(today()["id"])
    assert len(days) > 7
    add("爸爸去世前没能陪他")
    assert today() is None
