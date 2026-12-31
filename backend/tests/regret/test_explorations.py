import pytest

from app import db

from app.catalog import NEEDS
from app.services import explorations, items, needs

ME = 1
DEMO = ["爸爸在旁边，我们都没说话但很安心", "总说忙，一拖再拖", "怕以后没有机会再和他一起待着"]


def new_item(client, title="学会拉花", **body):
    return client.post("/api/items", json={"title": title, "regret_level": 1, **body}).json()


def start(client, item_id):
    r = client.post("/api/explorations", json={"item_id": item_id})
    assert r.status_code == 201, r.text
    return r.json()


def post(client, e, action, **body):
    return client.post(f"/api/explorations/{e['id']}/{action}", json=body)


def answer_all(client, e, texts=DEMO):
    for text in texts:
        r = post(client, e, "answers", answer=text)
        assert r.status_code == 200, r.text
    return r.json()


def assert_refused(response, code):
    assert (response.status_code, response.json()["detail"]["code"]) == (409, code)


# —— 主线 ——


def test_demo_path_from_regret_to_confirmed_need(client):
    item = client.get("/api/items/regrets").json()["items"][0]
    e = start(client, item["id"])
    assert (e["status"], e["step"], e["answers"], e["candidates"]) == ("active", 1, [], [])
    assert item["title"] in e["question"]

    e2 = post(client, e, "answers", answer=f"  {DEMO[0]}  ").json()
    assert e2["step"] == 2 and e2["question"] != e["question"]
    assert e2["answers"] == [{"step": 1, "question": e["question"], "answer": DEMO[0]}]

    done = answer_all(client, e, DEMO[1:])
    assert (done["step"], done["question"], done["support_notice"]) == (4, None, None)
    assert [c["need_key"] for c in done["candidates"]][0] == "companionship"
    assert done["candidates"][0]["evidence"] == ["爸爸在旁边", "我们都没说话但很安心", DEMO[2]]

    ok = post(client, e, "confirm", need_key="companionship", statement=" 想多陪陪他 ").json()
    assert ok["status"] == "confirmed" and ok["statement"] == "想多陪陪他"
    assert ok["confirmed_need"] == {"key": "companionship", "label": "陪伴"}

    listed = next(i for i in client.get("/api/items").json()["items"] if i["id"] == item["id"])
    assert listed["exploration"] == {"id": e["id"], "status": "confirmed", "need": ok["confirmed_need"]}
    assert start(client, item["id"])["id"] == e["id"]


def test_any_of_the_eight_needs_can_be_confirmed(client):
    e = start(client, new_item(client)["id"])
    offered = {c["need_key"] for c in answer_all(client, e)["candidates"]}
    other = next(k for k in NEEDS if k not in offered)
    assert post(client, e, "confirm", need_key="money").status_code == 422
    assert post(client, e, "confirm", need_key=other).json()["confirmed_need"]["key"] == other


def test_order_is_enforced(client):
    e = start(client, new_item(client)["id"])
    assert_refused(post(client, e, "confirm", need_key="courage"), "answers_incomplete")
    assert post(client, e, "answers", answer=" \n").status_code == 422
    assert post(client, e, "answers", answer="长" * 1001).status_code == 422
    answer_all(client, e)
    assert_refused(post(client, e, "answers", answer="第四次"), "answers_complete")
    post(client, e, "confirm", need_key="courage")
    assert_refused(post(client, e, "confirm", need_key="peace"), "not_active")
    assert_refused(post(client, e, "abandon"), "not_active")


def test_start_returns_active_one_and_abandon_allows_a_fresh_start(client):
    item = new_item(client)
    e = start(client, item["id"])
    assert start(client, item["id"])["id"] == e["id"]
    gone = post(client, e, "abandon").json()
    assert (gone["status"], gone["question"]) == ("abandoned", None)
    assert_refused(post(client, e, "answers", answer="还想说"), "not_active")
    listed = next(i for i in client.get("/api/items").json()["items"] if i["id"] == item["id"])
    assert listed["exploration"] is None
    assert start(client, item["id"])["id"] != e["id"]


# —— 事项变化 ——


def test_completing_the_item_ends_an_unfinished_exploration(client):
    item = new_item(client)
    e = start(client, item["id"])
    client.patch(f"/api/items/{item['id']}", json={"status": "done"})
    assert client.get(f"/api/explorations/{e['id']}").json()["status"] == "abandoned"
    assert_refused(client.post("/api/explorations", json={"item_id": item["id"]}), "item_done")


def test_completing_the_item_keeps_a_confirmed_need_but_not_as_latest(conn):
    def confirmed(title):
        item = items.create_item(conn, ME, title)
        e = explorations.start(conn, ME, item["id"])
        for text in DEMO:
            explorations.answer(conn, ME, e["id"], text)
        return item, explorations.confirm(conn, ME, e["id"], "companionship")

    assert explorations.latest_confirmed(conn, ME) is None
    _, first = confirmed("第一件")
    item, second = confirmed("第二件")
    assert explorations.latest_confirmed(conn, ME)["id"] == second["id"]
    items.update_item(conn, ME, item["id"], {"status": "done"})
    assert explorations.get(conn, ME, second["id"])["status"] == "confirmed"
    assert explorations.latest_confirmed(conn, ME)["id"] == first["id"]


def test_renaming_changes_next_question_not_past_ones(client):
    item = new_item(client, "旧标题")
    e = start(client, item["id"])
    post(client, e, "answers", answer="很平静")
    client.patch(f"/api/items/{item['id']}", json={"title": "新{标题}"})
    now = client.get(f"/api/explorations/{e['id']}").json()
    assert "新{标题}" in now["question"]
    assert "旧标题" in now["answers"][0]["question"]


def test_other_peoples_explorations_are_not_found(conn, client):
    theirs = items.create_item(conn, 2, "周屿的事")
    e = explorations.start(conn, 2, theirs["id"])
    conn.commit()
    assert client.post("/api/explorations", json={"item_id": theirs["id"]}).status_code == 404
    assert client.get(f"/api/explorations/{e['id']}").status_code == 404
    assert post(client, e, "answers", answer="偷看").status_code == 404
    assert post(client, e, "confirm", need_key="peace").status_code == 404
    assert post(client, e, "abandon").status_code == 404


# —— 危机表达 ——


def test_support_answer_is_saved_and_stops_everything(client):
    item = new_item(client)
    e = start(client, item["id"])
    r = post(client, e, "answers", answer="其实我不想活了")
    assert r.status_code == 200
    # 重新读取，确认回答真的提交了，而不只是出现在响应里。
    saved = client.get(f"/api/explorations/{e['id']}").json()
    assert saved == r.json()
    assert saved["answers"][0]["answer"] == "其实我不想活了"
    assert (saved["step"], saved["question"], saved["candidates"]) == (1, None, [])
    for number in ("12356", "120", "110"):
        assert number in saved["support_notice"]

    assert_refused(post(client, e, "answers", answer="没事了"), "support_first")
    assert_refused(post(client, e, "confirm", need_key="peace"), "support_first")
    assert post(client, e, "abandon").json()["status"] == "abandoned"


def test_support_in_last_answer_or_statement_or_title(client):
    e = start(client, new_item(client)["id"])
    last = answer_all(client, e, [*DEMO[:2], "想结束自己的生命"])
    assert last["support_notice"] and last["candidates"] == []

    e = start(client, new_item(client)["id"])
    answer_all(client, e)
    r = post(client, e, "confirm", need_key="peace", statement="我想伤害自己").json()
    assert (r["status"], r["confirmed_need"]) == ("active", None)
    assert r["support_notice"] and r["statement"] == "我想伤害自己"

    # 这样的标题现在记不进来，但旧数据里可能有
    item = new_item(client)
    assert client.patch(f"/api/items/{item['id']}", json={"title": "结束生命"}).status_code == 422
    with db.connect() as conn:
        conn.execute("UPDATE items SET title = '结束生命' WHERE id = ?", (item["id"],))
    e = start(client, item["id"])
    assert e["support_notice"] and e["question"] is None


@pytest.mark.parametrize(
    "text",
    ["不想活了", "我真的不 想 活 了", "有时候会想自杀", "想结束生命", "想结束自己的生命", "会伤害自己",
     "想过轻生", "活着没意思", "不如死了", "我想死", "有时想死了算了", "再也没有活下去的勇气", "想离开这个世界", "难受到想死"],
)
def test_needs_support_hits(text):
    assert needs.needs_support(text)


@pytest.mark.parametrize(
    "text",
    ["累死了", "想死你了", "想死我爸做的菜了", "累得想死", "笑死了算了", "热死了", "不想活得这么累",
     "不想活在别人的眼光里", "年轻生活太忙", "独自伤心了很久", "怕伤害自己的膝盖", "跳楼价买的吉他",
     "爸爸离开人世那年", "一个自杀式的加班", "这辈子值了", *DEMO],
)
def test_needs_support_misses(text):
    assert not needs.needs_support(text)


# —— 需求推断 ——


def top(*texts):
    return needs.infer(list(texts))[0]


def found(*texts):
    return {c["need_key"] for c in needs.infer(list(texts)) if c["evidence"]}


@pytest.mark.parametrize(
    "need_key, text",
    [
        ("companionship", "想跟妈妈一起做顿饭"),
        ("companionship", "不想一个人去"),
        ("companionship", "一直没人陪"),
        ("companionship", "身边有爸爸"),
        ("companionship", "爸妈都在，很温暖"),
        ("being_seen", "没人知道我有多努力"),
        ("freedom", "一个人走走，按自己的节奏来"),
        ("courage", "我一直不敢跳下去"),
        ("belonging", "想要那种家的感觉"),
        ("expression", "有些话一直没说出口"),
        ("growth", "想看到自己比去年进步"),
        ("peace", "那件事一直放不下"),
    ],
)
def test_each_need_has_a_recognisable_phrase(need_key, text):
    assert top(text)["need_key"] == need_key


@pytest.mark.parametrize(
    "need_key, text",
    [
        ("freedom", "不想一个人去"),
        ("freedom", "每一个人走过来"),
        ("freedom", "自由泳太难了"),
        ("companionship", "不想和他们一起去"),
        ("companionship", "并不是因为孤单"),
        ("expression", "我们都没说话"),
        ("belonging", "下班回家太晚"),
        ("belonging", "这是自己人生的事"),
        ("courage", "怕以后没有机会"),
        ("being_seen", "不想被别人注意"),
    ],
)
def test_negation_and_substrings_do_not_count(need_key, text):
    assert need_key not in found(text)


@pytest.mark.parametrize("text", ["不想错过和爸爸一起的早晨", "不是不想一起去", "是不是孤单久了"])
def test_double_negation_still_counts(text):
    assert "companionship" in found(text)


@pytest.mark.parametrize("texts", [DEMO, ["不知道"], [], ["孤单" + "啊" * 200]])
def test_infer_shape_and_honest_evidence(texts):
    result = needs.infer(texts)
    assert len({c["need_key"] for c in result}) == 3
    for c in result:
        assert set(c) == {"need_key", "label", "description", "reason", "evidence"}
        assert all(e and any(e in t for t in texts) for e in c["evidence"])
        if c["evidence"]:
            assert "也许" in c["reason"]
        else:
            assert c["reason"] == "没有直接依据，列出来供你对照。"


def test_answer_for_a_question_already_answered_elsewhere_is_not_misfiled(client):
    item = client.get("/api/items/regrets").json()["items"][0]
    url = f"/api/explorations/{client.post('/api/explorations', json={'item_id': item['id']}).json()['id']}"
    assert client.post(f"{url}/answers", json={"step": 1, "answer": "设备上先答了"}).json()["step"] == 2
    late = client.post(f"{url}/answers", json={"step": 1, "answer": "大屏随后也答了第一题"})
    assert (late.status_code, late.json()["detail"]["code"]) == (409, "step_changed")
    assert len(client.get(url).json()["answers"]) == 1
