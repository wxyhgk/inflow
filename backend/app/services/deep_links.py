"""深度链接：双方同意后，由浅入深交换三层回答，再写下共同的第一步。"""

import sqlite3

from .. import db, hooks
from ..catalog import ACTIVITIES
from ..errors import api_error, not_found
from . import connections, users

TOTAL_LAYERS = 3
LAYERS = (
    ("一件小事", "关于「{activity}」，有没有一件你没告诉过别人的小事？"),
    ("它的分量", "这件事真正对你意味着什么？"),
    ("怎么相伴", "如果一起做，你希望对方怎么陪你？"),
)

# 对方的三层回答都是预先写好的：第一层随活动变化，后两层随需求变化。
SMALL_THINGS = {
    "sunrise_hike": "我其实去过一次山脚。那天闹钟响了，我坐在车里等到天亮，没有上去。",
    "write_story": "我给小说里的一个人用了自己小时候的小名，没有人发现。",
    "solo_trip": "我有一次把票加进了购物车，看着它过期，也没有跟谁说。",
    "learn_instrument": "我只在没人在家的时候练，听到开门声就停下来。",
    "first_skydive": "我跟别人说是天气不好才没跳成，其实取消的时候我松了一口气。",
    "family_cooking": "有一次做坏了，我没告诉家里人，自己把它吃完了。",
    "learn_swim": "朋友约我去海边，我总说不爱晒太阳，其实是不会游泳。",
    "old_friend": "我路过他家楼下好几次，每次都只是抬头看一眼。",
}
MEANINGS = {
    "companionship": "我想要的可能不是做成这件事，而是回头的时候，有人也在。",
    "being_seen": "我希望有人知道，我为它努力过，哪怕最后没有做成。",
    "freedom": "它像是一小块只属于我的时间，不用先问谁可不可以。",
    "courage": "我想知道，害怕的时候我也能往前走一步。",
    "belonging": "我想在做这件事的时候，觉得自己本来就属于这里。",
    "expression": "有些话我直接说不出口，也许能借着它说出来。",
    "growth": "我想证明现在的我，和几年前停在原地的我不一样了。",
    "peace": "做完它，我大概就能好好跟那段日子道别了。",
}
COMPANY = {
    "companionship": "不用一直找话说。走得慢的时候等等我，就很好。",
    "being_seen": "不用夸我。告诉我你留意到了什么，我会很高兴。",
    "freedom": "各自按自己的步子来，约好一个碰头的地方就行。",
    "courage": "别催我，也别替我决定。我犹豫的时候，陪我多站一会儿。",
    "belonging": "把我当成老熟人就好，不用特别照顾。",
    "expression": "我说得乱的时候，先听完，不用急着给建议。",
    "growth": "每次结束问我一句「今天多会了什么」，就够了。",
    "peace": "如果我突然安静下来，不用问为什么，坐在旁边就好。",
}


def _their_answer(link: sqlite3.Row, layer: int) -> str:
    if layer == 1:
        return SMALL_THINGS[link["activity_key"]]
    return (MEANINGS if layer == 2 else COMPANY)[link["need_key"]]


def _owned(conn, user_id: int, deep_link_id: int) -> sqlite3.Row:
    r = conn.execute(
        """SELECT d.*, c.requester_id, c.target_id, c.activity_key, c.need_key
           FROM deep_links d JOIN connections c ON c.id = d.connection_id
           WHERE d.id = ? AND ? IN (c.requester_id, c.target_id)""",
        (deep_link_id, user_id),
    ).fetchone()
    if r is None:
        raise not_found("深度链接")
    return r


def _other(link: sqlite3.Row, user_id: int) -> int:
    return link["target_id"] if link["requester_id"] == user_id else link["requester_id"]


def _get(conn, user_id: int, deep_link_id: int) -> dict:
    link = _owned(conn, user_id, deep_link_id)
    mine, theirs = {}, {}
    for a in conn.execute("SELECT * FROM deep_link_answers WHERE deep_link_id = ?", (deep_link_id,)):
        (mine if a["user_id"] == user_id else theirs)[a["layer"]] = a["answer"]
    activity = ACTIVITIES.get(link["activity_key"], "你们聊起的这件事")
    real = users.is_real(conn, _other(link, user_id))
    inviter = conn.execute("SELECT inviter_id FROM deep_link_invites WHERE deep_link_id = ?", (deep_link_id,)).fetchone()
    return {
        "id": link["id"],
        "connection_id": link["connection_id"],
        "status": link["status"],
        "layer": link["layer"],
        "total_layers": TOTAL_LAYERS,
        "layers": [
            {
                "layer": n,
                "title": title,
                "prompt": prompt.format(activity=activity),
                "my_answer": mine.get(n),
                "their_answer": theirs.get(n) if n in mine else None,
            }
            for n, (title, prompt) in enumerate(LAYERS, start=1)
        ],
        "first_step": link["first_step"],
        "simulated": not real,
        "incoming": bool(inviter and inviter["inviter_id"] != user_id),
    }


def _update(conn, deep_link_id: int, column: str, value) -> None:
    conn.execute(
        f"UPDATE deep_links SET {column} = ?, updated_at = ? WHERE id = ?", (value, db.now(), deep_link_id)
    )


def current(conn: sqlite3.Connection, user_id: int, connection_id: int) -> dict | None:
    """最近一次深度链接，包括已婉拒或已结束的。"""
    connections.get(conn, user_id, connection_id)
    r = conn.execute(
        "SELECT id FROM deep_links WHERE connection_id = ? ORDER BY id DESC LIMIT 1", (connection_id,)
    ).fetchone()
    return _get(conn, user_id, r["id"]) if r else None


def invite(conn: sqlite3.Connection, user_id: int, connection_id: int) -> dict:
    connection = connections.get(conn, user_id, connection_id)
    if connection["status"] != "accepted":
        raise api_error(409, "not_connected", "连接建立之后才能邀请深度链接。")
    if connection["deep_link_status"] in ("invited", "active"):
        raise api_error(409, "already_invited", "你们已经有一条进行中的深度链接。")
    now = db.now()
    created = conn.execute(
        "INSERT INTO deep_links (connection_id, status, created_at, updated_at) VALUES (?, 'invited', ?, ?)",
        (connection_id, now, now),
    )
    conn.execute("INSERT INTO deep_link_invites (deep_link_id, inviter_id) VALUES (?, ?)", (created.lastrowid, user_id))
    return _get(conn, user_id, created.lastrowid)


def simulate_response(conn: sqlite3.Connection, user_id: int, deep_link_id: int, accept: bool) -> dict:
    link = _owned(conn, user_id, deep_link_id)
    # 深度链接没有单独记录邀请人；原型里能操作的只有连接的发起人，按它判断。
    if link["requester_id"] != user_id:
        raise api_error(403, "not_requester", "只有发起的一方可以演示对方的回应。")
    connections.refuse_simulating_real(conn, link["target_id"])
    if link["status"] != "invited":
        raise api_error(409, "not_pending", "这份邀请已经有结果了。")
    _update(conn, deep_link_id, "status", "active" if accept else "declined")
    return _get(conn, user_id, deep_link_id)


def respond(conn: sqlite3.Connection, user_id: int, deep_link_id: int, accept: bool) -> dict:
    """真人之间：由被邀请的一方自己决定。"""
    link = _owned(conn, user_id, deep_link_id)
    if not _get(conn, user_id, deep_link_id)["incoming"]:
        raise api_error(403, "not_yours_to_answer", "要等对方回应。")
    if link["status"] != "invited":
        raise api_error(409, "not_pending", "这份邀请已经有结果了。")
    _update(conn, deep_link_id, "status", "active" if accept else "declined")
    return _get(conn, user_id, deep_link_id)


def _require_active(link: sqlite3.Row) -> None:
    if link["status"] != "active":
        raise api_error(409, "not_active", "双方都同意、并且还没有结束时，才能继续。")


def answer(conn: sqlite3.Connection, user_id: int, deep_link_id: int, text: str) -> dict:
    link = _owned(conn, user_id, deep_link_id)
    _require_active(link)
    layer = link["layer"]
    if layer > TOTAL_LAYERS:
        raise api_error(409, "layers_done", "三层都已经答完，可以写下一起迈出的第一步了。")
    other_id = _other(link, user_id)
    if users.is_real(conn, other_id):
        return _answer_with_real(conn, user_id, other_id, link, text)
    now = db.now()
    # 对方的回答和我的同时写入，在我答完之前数据库里也没有它。
    conn.executemany(
        """INSERT INTO deep_link_answers (deep_link_id, user_id, layer, answer, simulated, created_at)
           VALUES (?, ?, ?, ?, ?, ?)""",
        [
            (deep_link_id, user_id, layer, text, 0, now),
            (deep_link_id, other_id, layer, _their_answer(link, layer), 1, now),
        ],
    )
    _update(conn, deep_link_id, "layer", layer + 1)
    return _get(conn, user_id, deep_link_id)


def _answer_with_real(conn, user_id: int, other_id: int, link: sqlite3.Row, text: str) -> dict:
    """两边都答完这一层才往下走；先答的人看不到对方的，后答的人也不会提前看到。"""
    answered = {
        r["user_id"]
        for r in conn.execute(
            "SELECT user_id FROM deep_link_answers WHERE deep_link_id = ? AND layer = ?", (link["id"], link["layer"])
        )
    }
    if user_id in answered:
        raise api_error(409, "waiting_for_them", "你已经答过这一层了，等等对方。")
    conn.execute(
        "INSERT INTO deep_link_answers (deep_link_id, user_id, layer, answer, created_at) VALUES (?, ?, ?, ?, ?)",
        (link["id"], user_id, link["layer"], text, db.now()),
    )
    if other_id in answered:
        _update(conn, link["id"], "layer", link["layer"] + 1)
    return _get(conn, user_id, link["id"])


def set_first_step(conn: sqlite3.Connection, user_id: int, deep_link_id: int, text: str) -> dict:
    link = _owned(conn, user_id, deep_link_id)
    _require_active(link)
    if link["layer"] <= TOTAL_LAYERS:
        raise api_error(409, "layers_incomplete", "先一起答完三层，再写第一步。")
    _update(conn, deep_link_id, "first_step", text)
    return _get(conn, user_id, deep_link_id)


def end(conn: sqlite3.Connection, user_id: int, deep_link_id: int) -> dict:
    link = _owned(conn, user_id, deep_link_id)
    if link["status"] not in ("invited", "active"):
        raise api_error(409, "already_ended", "这条深度链接已经结束了。")
    _update(conn, deep_link_id, "status", "ended")
    return _get(conn, user_id, deep_link_id)


@hooks.on("connection_closed")
def _end_with(conn: sqlite3.Connection, connection_id: int) -> None:
    conn.execute(
        "UPDATE deep_links SET status = 'ended', updated_at = ? WHERE connection_id = ? AND status IN ('invited', 'active')",
        (db.now(), connection_id),
    )
