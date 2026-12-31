"""胸前设备的模拟：解析手势和语音意图，再交给各业务服务。

屏幕朝外，旁人看得见也听得见。所以每条播报、每个页面都同时准备「通用」和
「私人」两份文字，由 handle 和 _screen 按遮挡状态选一份；除此之外没有别的出口。
"""

import re
import sqlite3
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from fastapi import HTTPException

from .. import db, hooks
from . import explorations, items, matching, needs, twins

PAGES = ["clock", "items", "explore", "match", "twin"]
PAGE_NAMES = {"clock": "首页", "items": "清单", "explore": "探索", "match": "同伴", "twin": "数字人"}
TITLE_LIMIT = 10
BODY_LIMIT = 36
BATTERY = 86
Spoken = Literal["voice", "moment"]  # 带着话来的两种事件：命令或回答；刚做过的一件事


@dataclass
class Reply:
    public: str
    private: str | None = None  # 只在抬起时播报；缺省与 public 相同
    navigate: str | None = None
    changed: bool = False
    icon: str | None = None  # 新长出的那盏灯；旁人看得见，只给图标不给标题


@dataclass
class View:
    title: str
    body: str
    public: str  # 遮挡时代替 body
    hint: str
    index: int = 0
    count: int = 0


# ---- 状态与事件 ----


def _load(conn: sqlite3.Connection, user_id: int) -> dict:
    found = db.row(conn.execute("SELECT * FROM device_state WHERE user_id = ?", (user_id,)).fetchone())
    return found or {
        "user_id": user_id, "page": "clock", "cursor": 0, "shielded": 1, "muted": 0, "exploration_id": None,
    }


def _save(conn: sqlite3.Connection, state: dict) -> None:
    conn.execute(
        """INSERT INTO device_state (user_id, page, cursor, shielded, muted, exploration_id, updated_at)
           VALUES (:user_id, :page, :cursor, :shielded, :muted, :exploration_id, :updated_at)
           ON CONFLICT (user_id) DO UPDATE SET page = excluded.page, cursor = excluded.cursor,
             shielded = excluded.shielded, muted = excluded.muted,
             exploration_id = excluded.exploration_id, updated_at = excluded.updated_at""",
        {**state, "updated_at": db.now()},
    )


def get_state(conn: sqlite3.Connection, user_id: int) -> dict:
    return _render(conn, user_id, _load(conn, user_id))


@hooks.on("exploration_started")
def follow(conn: sqlite3.Connection, user_id: int, exploration_id: int) -> None:
    """在大屏打开的探索，也可以接着在设备上回答。不翻页，也不改变遮挡。"""
    _save(conn, _load(conn, user_id) | {"exploration_id": exploration_id})


def list_events(conn: sqlite3.Connection, user_id: int, limit: int = 20) -> list[dict]:
    return db.rows(
        conn.execute(
            "SELECT id, kind, spoken, created_at FROM device_events WHERE user_id = ? ORDER BY id DESC LIMIT ?",
            (user_id, limit),
        )
    )


def handle(conn: sqlite3.Connection, user_id: int, kind: str, text: str | None = None) -> dict:
    state = _load(conn, user_id)
    try:
        if kind == "voice":
            reply = _voice(conn, user_id, state, text or "")
        elif kind == "moment":
            reply = _moment(conn, user_id, state, text or "")
        else:
            reply = GESTURES[kind](conn, user_id, state)
    except HTTPException as error:
        if error.status_code >= 500:
            raise
        reply = _refusal(user_id, state, error)
    _save(conn, state)
    # 记录里只留通用说法：私人播报可能复述了语音原文，而记录随时可以在遮挡时读到。
    conn.execute(
        "INSERT INTO device_events (user_id, kind, spoken, created_at) VALUES (?, ?, ?, ?)",
        (user_id, kind, reply.public, db.now()),
    )
    return {
        "state": _render(conn, user_id, state),
        "spoken": reply.public if state["shielded"] or reply.private is None else reply.private,
        "navigate": reply.navigate,
        "changed": reply.changed,
        "icon": reply.icon,
    }


def say(conn: sqlite3.Connection, user_id: int, text: str) -> dict:
    """大屏的一句话入口：和设备听懂同样的话，但不遮挡，也不影响设备停在哪一页。

    听不出是要做什么时，不猜意图，只用用户的原话给一点回应，并提议从哪件事开始。
    """
    state = {"page": "clock", "cursor": 0, "shielded": 0, "muted": 0, "exploration_id": None}
    if needs.needs_support(text):
        return _said(_support())
    try:
        reply = _voice(conn, user_id, state, text)
    except HTTPException as error:
        if error.status_code >= 500:
            raise
        reply = _refusal(user_id, state, error)
    if state["exploration_id"]:
        follow(conn, user_id, state["exploration_id"])
    if reply.public != UNCLEAR:
        return _said(reply)

    mentioned = _mentioned(conn, user_id, text)
    clue = next((c for c in needs.infer([text]) if c["evidence"]), None)
    target = mentioned or next(iter(items.regrets(conn, user_id)), None)
    offer = {"item_id": target["id"], "title": target["title"]} if target else None
    if mentioned:
        return _said(Reply(f"「{mentioned['title']}」还在你的清单上。要从它开始看看吗？"), offer)
    if clue:
        heard = f"你说「{clue['evidence'][0]}」。也许，心里想要的和「{clue['label']}」有关。"
        return _said(Reply(heard + ("要不要从放不下的那件事看起？" if offer else "")), offer)
    return {**_said(Reply("要记下来吗？")), "record": True}


def _said(reply: Reply, offer: dict | None = None) -> dict:
    return {
        "spoken": reply.private or reply.public,
        "navigate": reply.navigate,
        "changed": reply.changed,
        "offer": offer,
        "record": False,
    }


def _mentioned(conn, user_id, text: str) -> dict | None:
    """说到了清单上的哪件事：至少连续四个字相同，而且只对得上一件。"""
    said = _plain(text)
    pieces = {said[i : i + 4] for i in range(len(said) - 3)}
    found = [i for i in _open_items(conn, user_id) if any(p in _plain(i["title"]) for p in pieces)]
    return found[0] if len(found) == 1 else None


def _refusal(user_id: int, state: dict, error: HTTPException) -> Reply:
    """业务上的拒绝不是设备故障：换成温和的说法，不照搬可能带内容的原因。"""
    code = error.detail.get("code") if isinstance(error.detail, dict) else None
    if code == "consent_required":
        return _twin_setup(user_id)
    if code == "text_too_long":
        return Reply("这句话太长了，请说短一点。")
    if code == "not_found":
        return Reply("这条内容已经不在了。")
    if code == "support_first" and state["exploration_id"]:
        return Reply("请看大屏。", navigate=f"/explore/{state['exploration_id']}")
    return Reply("这一步现在做不了，请到大屏看看。")


# ---- 圆屏 ----


def _render(conn: sqlite3.Connection, user_id: int, state: dict) -> dict:
    view = _view(conn, user_id, state)
    shielded = bool(state["shielded"])
    return {
        "page": state["page"],
        "shielded": shielded,
        "muted": bool(state["muted"]),
        "screen": {
            "title": PAGE_NAMES[state["page"]] if shielded else _cut(view.title, TITLE_LIMIT),
            "body": _cut(view.public if shielded else view.body, BODY_LIMIT),
            "hint": "抬起查看" if shielded else view.hint,
            "index": view.index,
            "count": view.count,
        },
        "battery": BATTERY,
        "simulated": True,
    }


def _cut(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[: limit - 1] + "…"


def _view(conn: sqlite3.Connection, user_id: int, state: dict) -> View:
    try:
        return VIEWS[state["page"]](conn, user_id, state)
    except HTTPException as error:
        if error.status_code >= 500:
            raise
        return View(PAGE_NAMES[state["page"]], "请看大屏", "请看大屏", "左右滑换页")


def _clock_view(conn, user_id, state) -> View:
    regrets = items.summary(conn, user_id)["regrets_this_year"]
    body = f"还有 {regrets} 件事放不下" if regrets else "今天也慢慢来"
    return View(datetime.now().strftime("%H:%M"), body, "看见未完的你", "双击看清单")


def _items_view(conn, user_id, state) -> View:
    todo = _open_items(conn, user_id)
    if not todo:
        return View("清单", "没有未完成的事", "没有未完成的事", "说「记下…」添加")
    index = state["cursor"] % len(todo)
    item = todo[index]
    title = "放不下的事" if item["regret_level"] else "想做的事"
    return View(title, item["title"], f"有 {len(todo)} 件未完成", "单击下一条 双击探索", index, len(todo))


def _explore_view(conn, user_id, state) -> View:
    e = _exploration(conn, user_id, state)
    if e is None:
        return View("探索", "从最放不下的一件事开始", "还没有开始", "双击开始")
    if e["support_notice"]:
        return View("先停一停", "请看大屏", "请看大屏", "双击到大屏")
    if e["status"] == "confirmed":
        return View("已确认", f"你想要的是「{e['confirmed_need']['label']}」", "已经确认", "左滑看同伴")
    if e["question"] is None:
        return View("答完了", "请到大屏确认你的需求", "请到大屏确认", "双击到大屏")
    step, total = e["step"], e["total_steps"]
    return View(f"第 {step} 问", e["question"], f"第 {step} 问，共 {total} 问", "说出你的回答", step - 1, total)


def _match_view(conn, user_id, state) -> View:
    e = explorations.latest_confirmed(conn, user_id)
    if e is None:
        return View("同伴", "先完成一次探索", "先完成一次探索", "右滑去探索")
    found = matching.find_matches(conn, user_id, e["id"])
    if not (found["profile"] and found["profile"]["active"]):
        return View("同伴", "请到大屏开启匹配", "请到大屏开启匹配", "双击到大屏")
    matches = found["matches"]
    if not matches:
        return View("同伴", "暂时没有合适的人", "暂时没有合适的人", "双击到大屏")
    index = state["cursor"] % len(matches)
    match = matches[index]
    note = match["share_note"] or f"也想{match['activity']['label']}"
    return View(
        match["user"]["display_name"], note, f"有 {len(matches)} 位虚构同伴",
        "单击下一位 双击到大屏", index, len(matches),
    )


def _twin_view(conn, user_id, state) -> View:
    if not _twin_ready(conn, user_id):
        return View("数字人", "请到大屏先设置", "请到大屏先设置", "双击到大屏")
    replies = [m for m in twins.list_messages(conn, user_id, user_id) if m["role"] == "twin"]
    body = replies[-1]["body"] if replies else "想聊什么，直接说"
    return View("模拟·非本人", body, "模拟数字人 · 非本人", "直接说话")


VIEWS: dict[str, Callable[..., View]] = {
    "clock": _clock_view, "items": _items_view, "explore": _explore_view, "match": _match_view, "twin": _twin_view,
}


# ---- 手势 ----


def _go(state: dict, page: str) -> None:
    state["page"], state["cursor"] = page, 0


def _tap(conn, user_id, state) -> Reply:
    view = _view(conn, user_id, state)
    if state["page"] not in ("items", "match") or not view.count:
        return Reply(view.public, view.body)
    state["cursor"] = (view.index + 1) % view.count
    view = _view(conn, user_id, state)
    return Reply(f"第 {view.index + 1} 条，共 {view.count} 条。", view.body)


def _double_tap(conn, user_id, state) -> Reply:
    page = state["page"]
    if page == "clock":
        return _show_items(conn, user_id, state)
    if page == "items":
        todo = _open_items(conn, user_id)
        if not todo:
            return Reply("没有未完成的事。可以说「记下」加上想做的事。")
        return _start(conn, user_id, state, todo[state["cursor"] % len(todo)])
    if page == "explore":
        e = _exploration(conn, user_id, state)
        return _exploration_reply(e) if e else _start_regret(conn, user_id, state)
    if page == "match":
        return _show_matches(conn, user_id, state)
    return _show_twin(conn, user_id, state)


def _turn(step: int) -> Callable[..., Reply]:
    def turn(conn, user_id, state) -> Reply:
        _go(state, PAGES[(PAGES.index(state["page"]) + step) % len(PAGES)])
        return Reply(PAGE_NAMES[state["page"]])

    return turn


def _raise(conn, user_id, state) -> Reply:
    state["shielded"] = 0
    return Reply("已显示。放下就会遮住。")


def _lower(conn, user_id, state) -> Reply:
    state["shielded"] = 1
    return Reply("已遮住。")


def _mute(conn, user_id, state) -> Reply:
    state["muted"] = int(not state["muted"])
    return Reply("已静音，不再听你说话。" if state["muted"] else "已取消静音。")


GESTURES: dict[str, Callable[..., Reply]] = {
    "tap": _tap,
    "double_tap": _double_tap,
    "swipe_left": _turn(1),
    "swipe_right": _turn(-1),
    "raise": _raise,
    "lower": _lower,
    "mute": _mute,
}


# ---- 语音 ----

UNCLEAR = "可以说：记下一件事、完成了某件事、遗憾、谁和我一样，或者和另一个我聊聊。"
EDGE = " \t\r\n\u3000。．.！!？?，,、；;：:…~～—"
QUOTES = "「」『』“”\"'"

RECORD = re.compile(r"(?:请|麻烦)?(?:帮我|给我)?(?:记下来?|记一下|记录一下)(.*)", re.DOTALL)
DONE = re.compile(r"我?(?:已经|终于)?完成了(.*)", re.DOTALL)
# 「我想想」「我想起」「我想念」是在说话，不是要记一件事。
WISH = re.compile(r"我想(?!想|一想|一下|起|到|不|念)要?(.*)", re.DOTALL)


def _voice(conn, user_id, state, text: str) -> Reply:
    if state["muted"]:
        return Reply("设备已静音，请先取消静音。")
    said = text.strip(EDGE)
    if not said:
        return Reply("没有听清，请再说一遍。")

    command = _full_command(said)
    if command:
        return command(conn, user_id, state)
    if state["page"] == "explore":
        e = _exploration(conn, user_id, state)
        if e:
            return _answer(conn, user_id, e, text)

    record, done = RECORD.fullmatch(said), DONE.fullmatch(said)
    if state["page"] == "twin" and not record:
        # 聊天里说「完成了……」多半是在讲事情，只有对得上清单才当作命令。
        if done and _find_open(conn, user_id, done[1]):
            return _complete(conn, user_id, done[1])
        return _chat(conn, user_id, text)

    if needs.needs_support(said):
        return _support()  # 不能把求助当成一件「想做的事」记下来
    if record:
        return _record(conn, user_id, record[1])
    if done:
        return _complete(conn, user_id, done[1])
    wish = WISH.fullmatch(said)
    if wish:
        command = _full_command(wish[1]) or KEYWORDS.get(wish[1])
        return command(conn, user_id, state) if command else _record(conn, user_id, wish[1])
    for word, command in KEYWORDS.items():
        if word in said:
            return command(conn, user_id, state)
    return Reply(UNCLEAR)


def _moment(conn, user_id, state, text: str) -> Reply:
    """刚做过的一件事，和大屏按住说话一样：整句就是标题，不解析命令。"""
    if state["muted"]:
        return Reply("设备已静音，请先取消静音。")
    title = text.strip(EDGE)
    if not title:
        return Reply("没有听清，请再说一遍。")
    if needs.needs_support(title):
        return _support()
    item = items.create_item(conn, user_id, title, status="done")
    return Reply("一盏灯亮了。", f"一盏灯亮了：{item['title']}", changed=True, icon=item["scene"]["icon"])


def _support() -> Reply:
    return Reply("先停一停。请联系一位你信任的人；有紧急危险，请拨打 120 或 110。", needs.SUPPORT_NOTICE)


def _record(conn, user_id, title: str) -> Reply:
    title = title.strip(EDGE)
    if not title:
        return Reply("想记下什么？请连着一起说，例如「记下，去看海」。")
    item = items.create_item(conn, user_id, title)
    return Reply("已记下一件事。", f"记下了：{item['title']}", changed=True)


def _plain(text: str) -> str:
    return re.sub(r"[\W_]+", "", text).lower()


def _find_open(conn, user_id, spoken_title: str) -> list[dict]:
    target = _plain(spoken_title)
    if not target:
        return []
    titled = [(_plain(item["title"]), item) for item in _open_items(conn, user_id)]
    exact = [item for title, item in titled if title == target]
    return exact or [item for title, item in titled if title and (target in title or title in target)]


def _complete(conn, user_id, spoken_title: str) -> Reply:
    if not _plain(spoken_title):
        return Reply("完成了哪一件？请连着名字一起说。")
    found = _find_open(conn, user_id, spoken_title)
    if not found:
        return Reply("没有找到这件未完成的事。", f"没有找到「{spoken_title.strip(EDGE + QUOTES)}」这件未完成的事。")
    if len(found) > 1:
        return Reply(f"有 {len(found)} 件对得上，请说得更具体一点。")
    item = items.update_item(conn, user_id, found[0]["id"], {"status": "done"})
    return Reply("已标记完成一件事。", f"完成了：{item['title']}", changed=True)


def _answer(conn, user_id, e: dict, text: str) -> Reply:
    if e["question"] is None:
        return _exploration_reply(e)
    return _exploration_reply(explorations.answer(conn, user_id, e["id"], text), changed=True)


def _chat(conn, user_id, text: str) -> Reply:
    asking_help = needs.needs_support(text)
    if not _twin_ready(conn, user_id):
        return _support() if asking_help else _twin_setup(user_id)
    sent = twins.send_message(conn, user_id, user_id, text)
    private = f"模拟数字人：{sent['reply']['body']}"
    if asking_help:
        return Reply("请看大屏。", private, navigate=f"/twin/{user_id}", changed=True)
    return Reply("模拟数字人回复了，抬起查看。", private, changed=True)


# ---- 各页的主操作 ----


def _open_items(conn, user_id) -> list[dict]:
    """今年的遗憾在前，其余未完成的在后。"""
    regrets = items.regrets(conn, user_id)
    first = {item["id"] for item in regrets}
    return regrets + [i for i in items.list_items(conn, user_id, status="open") if i["id"] not in first]


def _exploration(conn, user_id, state) -> dict | None:
    """设备上正在进行的探索；在大屏放弃或删除后就当作没有。"""
    if state["exploration_id"] is None:
        return None
    try:
        e = explorations.get(conn, user_id, state["exploration_id"])
    except HTTPException as error:
        if error.status_code != 404:
            raise
        return None
    return None if e["status"] == "abandoned" else e


def _start(conn, user_id, state, item: dict) -> Reply:
    e = explorations.start(conn, user_id, item["id"])
    _go(state, "explore")
    state["exploration_id"] = e["id"]
    return _exploration_reply(e, changed=item["exploration"] is None)


def _start_regret(conn, user_id, state) -> Reply:
    regrets = items.regrets(conn, user_id)
    if not regrets:
        return Reply("今年没有标记为遗憾的事。可以到大屏的清单里标记。", navigate="/list")
    return _start(conn, user_id, state, regrets[0])


def _exploration_reply(e: dict, changed: bool = False) -> Reply:
    if e["support_notice"]:
        public, private = "请看大屏。", None
    elif e["status"] == "confirmed":
        public, private = "这件事已经探索过了，请看大屏。", None
    elif e["question"] is None:
        public, private = "三个问题都答完了，请到大屏确认。", None
    else:
        public, private = f"第 {e['step']} 个问题准备好了，抬起查看。", e["question"]
    return Reply(public, private, navigate=f"/explore/{e['id']}", changed=changed)


def _show_clock(conn, user_id, state) -> Reply:
    _go(state, "clock")
    return Reply("已回到首页。")


def _show_items(conn, user_id, state) -> Reply:
    _go(state, "items")
    return Reply(f"有 {len(_open_items(conn, user_id))} 件未完成。", navigate="/list")


def _show_matches(conn, user_id, state) -> Reply:
    if state["page"] != "match":
        _go(state, "match")
    e = explorations.latest_confirmed(conn, user_id)
    if e is None:
        return Reply("先完成一次探索，并在大屏确认，才能找同伴。")
    view = _match_view(conn, user_id, state)
    return Reply(f"{view.public}。", navigate=f"/match/{e['id']}")


def _twin_ready(conn, user_id) -> bool:
    return twins.get_consent(conn, user_id)["status"] == "granted"


def _twin_setup(user_id: int) -> Reply:
    return Reply("请先到大屏设置你的数字人。", navigate=f"/twin/{user_id}")


def _show_twin(conn, user_id, state) -> Reply:
    _go(state, "twin")
    if not _twin_ready(conn, user_id):
        return _twin_setup(user_id)
    return Reply("模拟数字人在听，不是你本人。", navigate=f"/twin/{user_id}")


# 整句命令：在任何页面都有效，所以要足够明确，不会和探索回答、聊天混淆。
FULL_COMMANDS: list[tuple[re.Pattern, Callable[..., Reply]]] = [
    (re.compile(r"(?:回到|返回|回)首页"), _show_clock),
    (re.compile(r"(?:打开|回到|返回)(?:我的)?(?:人生)?清单"), _show_items),
    (re.compile(r"开始探索"), _start_regret),
    (re.compile(r"(?:看看|找找)?有?谁和我一样"), _show_matches),
    (re.compile(r"[和跟]另一个我(?:聊聊|聊一聊|说说话)"), _show_twin),
]
# 关键词：只在首页、清单、同伴页生效。
KEYWORDS: dict[str, Callable[..., Reply]] = {
    "首页": _show_clock,
    "另一个我": _show_twin,
    "数字人": _show_twin,
    "和我一样": _show_matches,
    "匹配": _show_matches,
    "遗憾": _start_regret,
    "探索": _start_regret,
    "清单": _show_items,
}


def _full_command(said: str) -> Callable[..., Reply] | None:
    return next((command for pattern, command in FULL_COMMANDS if pattern.fullmatch(said)), None)
