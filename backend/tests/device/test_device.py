import pytest

from app.catalog import NEEDS
from app.services import connections, device, explorations, items, matching, twins

# 同时用到两个 fixture 时 conn 要写在前面：先由它写入数据，client 启动时就不再写。
ME = 1
SUNRISE = "和爸爸一起看一次山顶日出"
ANSWERS = ["爸爸在我身边，我们一起坐着", "总说等下次，想起来心里空空的", "舍不得少陪他的那段时间"]
CRISIS = "我不想活了"


def say(conn, text):
    return device.handle(conn, ME, "voice", text)


def do(conn, *kinds):
    for kind in kinds:
        result = device.handle(conn, ME, kind)
    return result


def titles(conn, **kwargs):
    return [i["title"] for i in items.list_items(conn, ME, **kwargs)]


def confirm_sunrise(conn, active=True):
    item = items.regrets(conn, ME)[0]
    e = explorations.start(conn, ME, item["id"])
    for text in ANSWERS:
        explorations.answer(conn, ME, e["id"], text)
    explorations.confirm(conn, ME, e["id"], "companionship")
    matching.save_profile(conn, ME, e["id"], "想陪爸爸坐一会儿", active)
    return e["id"]


def allow_twin(conn):
    twins.grant(conn, ME, "self", ["companionship"], ["嗯，慢慢来吧。"])


def to_page(conn, page):
    while device.get_state(conn, ME)["page"] != page:
        do(conn, "swipe_left")


# ---- 接口 ----


def test_starts_shielded_on_clock(client):
    state = client.get("/api/device").json()
    assert (state["page"], state["shielded"], state["muted"]) == ("clock", True, False)
    assert state["battery"] == 86 and state["simulated"] is True
    assert set(state["screen"]) == {"title", "body", "hint", "index", "count"}


@pytest.mark.parametrize(
    "body", [{"kind": "shake"}, {"kind": "voice"}, {"kind": "voice", "text": "  "}, {}, {"kind": "voice", "text": "长" * 1001}]
)
def test_invalid_events_are_422(client, body):
    assert client.post("/api/device/events", json=body).status_code == 422
    assert client.get("/api/device/events").json()["events"] == []


def test_events_newest_first_without_spoken_words(client):
    client.post("/api/device/events", json={"kind": "raise"})
    said = client.post("/api/device/events", json={"kind": "voice", "text": "记下：去看海边的灯塔"}).json()
    assert "灯塔" in said["spoken"] and said["changed"] is True
    client.post("/api/device/events", json={"kind": "lower"})
    events = client.get("/api/device/events").json()["events"]
    assert [e["kind"] for e in events] == ["lower", "voice", "raise"]
    assert "灯塔" not in str(events)
    assert len(client.get("/api/device/events?limit=1").json()["events"]) == 1
    assert client.get("/api/device/events?limit=0").status_code == 422


# ---- 遮挡 ----


def private_texts(conn):
    texts = titles(conn) + [i["note"] for i in items.list_items(conn, ME) if i["note"]] + ANSWERS
    texts += [n["label"] for n in NEEDS.values()] + [n["description"] for n in NEEDS.values()]
    texts += [r["display_name"] for r in conn.execute("SELECT display_name FROM users")]
    texts += [r["share_note"] for r in conn.execute("SELECT share_note FROM match_profiles") if r["share_note"]]
    texts += [r["body"] for r in conn.execute("SELECT body FROM twin_messages")]
    texts += [r["question"] for r in conn.execute("SELECT question FROM exploration_answers")]
    # 圆屏会截短长文字，所以只比对开头，截短的泄露也能发现。
    return [t[:8] for t in texts]


@pytest.mark.parametrize("page", device.PAGES)
@pytest.mark.parametrize(
    ("kind", "text"),
    [
        ("tap", None), ("double_tap", None), ("swipe_left", None), ("swipe_right", None), ("lower", None), ("mute", None),
        ("voice", "记下：去看海边的灯塔"), ("voice", "我想去看海边的灯塔"),
        ("voice", "完成了把那篇写了一半的小说写完"), ("voice", "完成了一件不存在的灯塔"),
        ("voice", "遗憾"), ("voice", "开始探索"), ("voice", "谁和我一样"), ("voice", "和另一个我聊聊"),
        ("voice", "回到首页"), ("voice", "打开清单"), ("voice", "想到他我有点难过，孤单"), ("voice", CRISIS),
    ],
)
@pytest.mark.parametrize("stage", ["asking", "answered", "confirmed"])
def test_shielded_response_never_leaks(conn, client, page, kind, text, stage):
    allow_twin(conn)
    twins.send_message(conn, ME, ME, "今天有点想他")
    if stage == "confirmed":
        confirm_sunrise(conn)
    do(conn, "raise")
    say(conn, "开始探索")
    if stage == "answered":
        for answer in ANSWERS:
            say(conn, answer)
    do(conn, "lower")
    to_page(conn, page)
    conn.commit()
    before = client.get("/api/device")
    assert before.json()["page"] == page
    body = {"kind": kind} | ({"text": text} if text else {})
    after = client.post("/api/device/events", json=body)
    assert after.status_code == 200
    assert after.json()["state"]["shielded"] is True
    seen = before.text + after.text + client.get("/api/device/events").text
    leaked = [t for t in private_texts(conn) + ["灯塔", "难过", "不想活"] if t in seen]
    assert leaked == []


def test_raise_reveals_and_lower_hides_at_once(conn):
    to_page(conn, "items")
    raised = do(conn, "raise")
    assert raised["state"]["screen"]["body"] == SUNRISE
    lowered = do(conn, "lower")
    assert lowered["state"]["shielded"] is True and SUNRISE not in str(lowered)


def test_starting_and_answering_keep_shield_state(conn):
    to_page(conn, "items")
    assert do(conn, "double_tap")["state"]["shielded"] is True
    assert say(conn, ANSWERS[0])["state"]["shielded"] is True
    do(conn, "raise")
    assert say(conn, ANSWERS[1])["state"]["shielded"] is False


def test_screen_text_is_short(conn):
    confirm_sunrise(conn)
    items.create_item(conn, ME, "很长的标题" * 16, regret_level=3)
    allow_twin(conn)
    twins.send_message(conn, ME, ME, "我想和爸爸一起看日出，可是一直没有去成，心里不好受")
    do(conn, "raise")
    say(conn, "开始探索")
    for page in device.PAGES:
        to_page(conn, page)
        screen = device.get_state(conn, ME)["screen"]
        assert len(screen["title"]) <= 10 and len(screen["body"]) <= 36 and screen["hint"]


# ---- 手势 ----


def test_swipes_go_around_pages(conn):
    assert [do(conn, "swipe_left")["state"]["page"] for _ in device.PAGES] == ["items", "explore", "match", "twin", "clock"]
    assert do(conn, "swipe_right")["state"]["page"] == "twin"


def test_tap_moves_through_open_items_and_wraps(conn):
    do(conn, "raise")
    assert do(conn, "double_tap")["navigate"] == "/list"
    count = len(items.list_items(conn, ME, status="open"))
    seen = [device.get_state(conn, ME)["screen"]["body"]]
    seen += [do(conn, "tap")["state"]["screen"]["body"] for _ in range(count)]
    assert seen[0] == seen[-1] == SUNRISE
    assert set(seen) == set(titles(conn, status="open"))


def test_double_tap_starts_the_item_on_screen(conn):
    do(conn, "raise")
    to_page(conn, "items")
    shown = do(conn, "tap")["state"]["screen"]["body"]
    result = do(conn, "double_tap")
    e = explorations.get(conn, ME, int(result["navigate"].removeprefix("/explore/")))
    assert e["item_title"] == shown and result["changed"] is True
    to_page(conn, "items")
    do(conn, "tap")
    again = do(conn, "double_tap")
    assert again["navigate"] == result["navigate"] and again["changed"] is False


def test_empty_list(conn):
    for item in items.list_items(conn, ME, status="open"):
        items.delete_item(conn, ME, item["id"])
    to_page(conn, "items")
    assert do(conn, "double_tap")["changed"] is False
    assert do(conn, "tap")["state"]["screen"]["count"] == 0
    assert say(conn, "遗憾")["navigate"] == "/list"


# ---- 语音：清单 ----


@pytest.mark.parametrize("text", ["记下：去看海。", " 记下 去看海 ", "我想去看海！", "帮我记一下，去看海", "我想要去看海"])
def test_record(conn, text):
    result = say(conn, text)
    assert result["changed"] is True
    assert "去看海" in titles(conn, status="open")


@pytest.mark.parametrize("text", ["记下：", "我想", "记下" + "长" * 81, "我想想", "今天天气不错", "。。。"])
def test_nothing_recorded(conn, text):
    before = titles(conn)
    result = say(conn, text)
    assert result["changed"] is False and result["spoken"]
    assert titles(conn) == before


def test_wish_can_be_a_command_but_not_by_containing_a_keyword(conn):
    assert say(conn, "我想和另一个我聊聊")["state"]["page"] == "twin"
    say(conn, "回到首页")
    assert say(conn, "我想探索敦煌")["changed"] is True
    assert "探索敦煌" in titles(conn)


def test_complete_by_partial_title(conn):
    do(conn, "raise")
    result = say(conn, "我完成了，写了一半的小说。")
    assert result["changed"] is True and "小说" in result["spoken"]
    done = next(i for i in items.list_items(conn, ME) if "小说" in i["title"])
    assert (done["status"], done["completed_on"], done["regret_level"]) == ("done", "2026-12-30", 0)


def test_complete_ambiguous_missing_or_empty_changes_nothing(conn):
    items.create_item(conn, ME, "看海边日出")
    before = titles(conn, status="done")
    assert "更具体" in say(conn, "完成了日出")["spoken"]
    assert "没有找到" in say(conn, "完成了登月")["spoken"]
    assert "哪一件" in say(conn, "完成了")["spoken"]
    assert titles(conn, status="done") == before


def test_exact_title_beats_longer_ones(conn):
    items.create_item(conn, ME, "看海")
    items.create_item(conn, ME, "看海边日出")
    assert say(conn, "完成了看海")["changed"] is True
    assert "看海边日出" in titles(conn, status="open")


def test_muted_refuses_voice(conn):
    assert do(conn, "mute")["state"]["muted"] is True
    result = say(conn, "记下：去看海")
    assert "静音" in result["spoken"] and result["changed"] is False
    assert "去看海" not in titles(conn)
    do(conn, "mute")
    assert say(conn, "记下：去看海")["changed"] is True


# ---- 语音：探索 ----


def test_explore_by_voice_to_the_big_screen(conn):
    do(conn, "raise")
    started = say(conn, "遗憾")
    assert started["state"]["page"] == "explore" and SUNRISE in started["spoken"]
    exploration_id = int(started["navigate"].removeprefix("/explore/"))
    for answer in ANSWERS:
        result = say(conn, answer)
        assert result["changed"] is True
    assert "大屏" in result["spoken"] and result["navigate"] == started["navigate"]
    e = explorations.get(conn, ME, exploration_id)
    assert e["step"] == 4 and e["status"] == "active"
    extra = say(conn, "还有一句")
    assert extra["changed"] is False and "大屏" in extra["spoken"]


@pytest.mark.parametrize("text", ["完成了会很安心", "我想他在旁边", "想到遗憾和匹配这些词", "记下来也没用", "回到首页那样的平静"])
def test_answers_that_look_like_commands_are_answers(conn, text):
    e_id = int(say(conn, "遗憾")["navigate"].removeprefix("/explore/"))
    before = titles(conn)
    assert say(conn, text)["state"]["page"] == "explore"
    assert explorations.get(conn, ME, e_id)["answers"][0]["answer"] == text
    assert titles(conn) == before


def test_full_command_leaves_explore_without_answering(conn):
    e_id = int(say(conn, "遗憾")["navigate"].removeprefix("/explore/"))
    assert say(conn, "回到首页。")["state"]["page"] == "clock"
    assert explorations.get(conn, ME, e_id)["answers"] == []


def test_support_in_answer_points_to_the_big_screen(conn):
    start = say(conn, "遗憾")
    do(conn, "raise")
    for result in (say(conn, CRISIS), say(conn, "再说一句")):
        assert result["spoken"] == "请看大屏。" and result["navigate"] == start["navigate"]
        assert result["state"]["screen"]["body"] == "请看大屏"
    e = explorations.get(conn, ME, int(start["navigate"].removeprefix("/explore/")))
    assert e["support_notice"] and len(e["answers"]) == 1


@pytest.mark.parametrize("text", [CRISIS, f"记下：{CRISIS}", "我想结束自己的生命"])
def test_support_elsewhere_is_never_recorded(conn, text):
    before = titles(conn)
    result = say(conn, text)
    assert result["changed"] is False and "信任的人" in result["spoken"]
    assert titles(conn) == before


@pytest.mark.parametrize("how", ["abandon", "delete", "done"])
def test_exploration_that_is_gone(conn, how):
    e_id = int(say(conn, "遗憾")["navigate"].removeprefix("/explore/"))
    item_id = explorations.get(conn, ME, e_id)["item_id"]
    if how == "abandon":
        explorations.abandon(conn, ME, e_id)
    elif how == "delete":
        items.delete_item(conn, ME, item_id)
    else:
        items.update_item(conn, ME, item_id, {"status": "done"})
    assert device.get_state(conn, ME)["screen"]["body"] == "还没有开始"
    assert say(conn, "这是一句回答")["changed"] is False
    assert do(conn, "double_tap")["navigate"] not in (None, f"/explore/{e_id}")


# ---- 匹配与数字人 ----


def test_match_needs_exploration_then_consent_on_the_big_screen(conn):
    assert say(conn, "谁和我一样？")["navigate"] is None
    e_id = confirm_sunrise(conn, active=False)
    result = say(conn, "谁和我一样？")
    assert result["navigate"] == f"/match/{e_id}" and "开启" in result["spoken"]
    assert connections.list_connections(conn, ME) == []


def test_match_page_shows_people_but_never_connects(conn):
    e_id = confirm_sunrise(conn)
    do(conn, "raise")
    first = say(conn, "匹配")["state"]["screen"]
    second = do(conn, "tap")["state"]["screen"]
    assert first["count"] == 2 and {first["title"], second["title"]} == {"周屿", "沈禾"}
    result = do(conn, "double_tap")
    assert result["navigate"] == f"/match/{e_id}" and result["changed"] is False
    assert connections.list_connections(conn, ME) == []


def test_match_refusal_is_a_gentle_reply(conn, monkeypatch):
    from app.errors import api_error

    confirm_sunrise(conn)

    def refuse(*_):
        raise api_error(409, "support_first", SUNRISE)

    monkeypatch.setattr(matching, "find_matches", refuse)
    result = say(conn, "谁和我一样")
    assert "大屏" in result["spoken"] and result["state"]["screen"]["body"] == "请看大屏"
    assert SUNRISE not in str(result)


@pytest.mark.parametrize("revoked", [False, True])
def test_twin_without_consent_points_to_setup(conn, client, revoked):
    if revoked:
        allow_twin(conn)
        twins.revoke(conn, ME)
        conn.commit()
    for text in ("和另一个我聊聊", "今天有点累"):
        response = client.post("/api/device/events", json={"kind": "voice", "text": text})
        assert response.status_code == 200
        result = response.json()
        assert result["navigate"] == "/twin/1" and result["changed"] is False
        assert result["state"]["page"] == "twin"


def test_twin_talk(conn):
    allow_twin(conn)
    do(conn, "raise")
    say(conn, "和另一个我聊聊")
    before = titles(conn)
    result = say(conn, "我想爸爸了，今天终于完成了工作。")
    assert result["changed"] is True and result["spoken"].startswith("模拟数字人：")
    assert result["state"]["screen"]["title"] == "模拟·非本人"
    assert [m["role"] for m in twins.list_messages(conn, ME, ME)] == ["user", "twin"]
    assert titles(conn) == before
    assert say(conn, "记下：给爸爸打电话")["changed"] is True
    assert "给爸爸打电话" in titles(conn)


def test_support_on_twin_page(conn):
    say(conn, "数字人")
    assert "信任的人" in say(conn, CRISIS)["spoken"]
    allow_twin(conn)
    result = say(conn, CRISIS)
    assert result["spoken"] == "请看大屏。" and result["navigate"] == "/twin/1"


def test_server_errors_are_not_hidden(conn, monkeypatch):
    from fastapi import HTTPException

    def broken(*_):
        raise HTTPException(500, "x")

    monkeypatch.setattr(items, "create_item", broken)
    with pytest.raises(HTTPException):
        say(conn, "记下：去看海")


def test_state_survives_new_connection(client):
    client.post("/api/device/events", json={"kind": "raise"})
    client.post("/api/device/events", json={"kind": "swipe_left"})
    state = client.get("/api/device").json()
    assert (state["page"], state["shielded"]) == ("items", False)
    client.post("/api/demo/reset")
    state = client.get("/api/device").json()
    assert (state["page"], state["shielded"]) == ("clock", True)


def test_exploration_opened_on_the_big_screen_continues_on_the_device(client):
    regret = client.get("/api/items/regrets").json()["items"][0]
    e = client.post("/api/explorations", json={"item_id": regret["id"]}).json()
    state = client.get("/api/device").json()
    assert (state["page"], state["shielded"]) == ("clock", True)  # 不替佩戴者翻页，也不揭开遮挡

    client.post("/api/device/events", json={"kind": "swipe_left"})
    client.post("/api/device/events", json={"kind": "swipe_left"})
    client.post("/api/device/events", json={"kind": "voice", "text": "爸爸在旁边"})
    after = client.get(f"/api/explorations/{e['id']}").json()
    assert [a["answer"] for a in after["answers"]] == ["爸爸在旁边"]


def said(client, text):
    response = client.post("/api/say", json={"text": text})
    assert response.status_code == 200, response.text
    return response.json()


def test_say_runs_the_same_commands_without_touching_the_device(client):
    before = client.get("/api/device").json()
    added = said(client, "记下：去海边捡一次贝壳")
    assert "去海边捡一次贝壳" in added["spoken"] and added["changed"]
    started = said(client, "开始探索")
    assert started["navigate"].startswith("/explore/")
    after = client.get("/api/device").json()
    assert (after["page"], after["shielded"]) == (before["page"], before["shielded"])


def test_say_answers_a_feeling_with_the_users_own_words(client):
    regret = client.get("/api/items/regrets").json()["items"][0]
    reply = said(client, "最近总想有人陪着我")
    assert "陪伴" in reply["spoken"] and "也许" in reply["spoken"]
    assert reply["offer"] == {"item_id": regret["id"], "title": regret["title"]}
    assert not reply["changed"]


def test_say_recognises_an_item_on_the_list(client):
    reply = said(client, "又想起山顶日出了")
    assert reply["offer"]["title"] == "和爸爸一起看一次山顶日出"


def test_say_admits_when_it_does_not_understand(client):
    reply = said(client, "今天天气不错")
    assert reply["offer"] is None and reply["record"] and reply["spoken"] == "要记下来吗？"


def test_say_puts_support_first(client):
    reply = said(client, "记下：不想活了")
    assert "12356" in reply["spoken"] and not reply["changed"] and reply["offer"] is None
    assert client.post("/api/say", json={"text": "  "}).status_code == 422
