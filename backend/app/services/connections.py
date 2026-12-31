"""连接与来信。虚构人物的回应由演示者触发，回信是预先写好的；真人只能由本人回应。"""

import sqlite3

from .. import db, hooks
from ..catalog import activity_tag, need_tag
from ..errors import api_error, not_found
from . import matching, pairs, users

# 回信只说对方自己的事，不回应来信的具体内容，免得像是读懂了。
ACTIVITY_REPLIES = {
    "sunrise_hike": (
        "我把看日出的路线存了很久，一直没定日子。最怕的不是早起，是到了山顶身边没有人。",
        "我想先挑一座矮一点的山试试。能看到天亮就好，不用非得是最高的那座。",
    ),
    "write_story": (
        "我的小说一直收不了尾。每次打开，都先从头读一遍，读完就不想写了。",
        "我想先定下一个结尾，写得不好也先留着。",
    ),
    "solo_trip": (
        "我的行李清单写过好几版，票一直没有买。",
        "我想先把去的那张票定下来，别的到了再说。",
    ),
    "learn_instrument": (
        "我练来练去总是那几句，后面的一直没敢往下学。",
        "我想先把一首很短的曲子从头到尾练完，慢一点也行。",
    ),
    "first_skydive": (
        "跳伞的视频我看过很多遍，每次看到舱门打开就关掉了。",
        "我打算先去现场看别人跳一次，再决定自己跳不跳。",
    ),
    "family_cooking": (
        "家里那道菜我记得味道，自己做出来总差一点。",
        "我想下次回家时站在旁边看一遍，把用量记下来。",
    ),
    "learn_swim": (
        "我现在游不了多远，一慌就想站起来。",
        "我想先学会在水里不着急，距离慢慢加。",
    ),
    "old_friend": (
        "那位朋友的号码我还记得，一直没有拨出去。",
        "我想先发一张旧照片过去，不急着约时间。",
    ),
}
NEED_REPLIES = {
    "companionship": (
        "对我来说，有人一起在路上，比做成这件事本身更重要。",
        "我不需要一直有话说。旁边有人，就已经很不一样了。",
    ),
    "being_seen": (
        "我很少跟别人提自己花了多少力气，说出来总觉得像在邀功。",
        "有人记得我做过什么，我就会想再往前走一点。",
    ),
    "freedom": (
        "我想试一次不用跟谁解释的安排，哪怕只有一天。",
        "我喜欢各走各的，到了某个地方再碰头。",
    ),
    "courage": (
        "我总说等准备好再去，其实是有点怕。",
        "我想先做一个小到不会反悔的动作。",
    ),
    "belonging": (
        "我一直在找一个不用先介绍自己的地方。",
        "能有一件固定一起做的事，我会觉得踏实。",
    ),
    "expression": (
        "有些话我在心里排练过很多遍，一直没有说出口。",
        "我想先说给一个人听，不用说得很完整。",
    ),
    "growth": (
        "我想看到自己比上个月多会一点点，不用很多。",
        "我开始把每次的小进展记下来，回头看比想象中多。",
    ),
    "peace": (
        "有件过去的事，我还没有好好跟自己说完。",
        "我不求一下子放下，能平静地想起它就好。",
    ),
}
LAST_REPLY = "（预先写好的回信到这里就用完了。真正使用时，这里会等对方自己来写。）"


def _connection(conn, user_id: int, r: sqlite3.Row) -> dict:
    other_id = r["target_id"] if r["requester_id"] == user_id else r["requester_id"]
    link = conn.execute(
        "SELECT status FROM deep_links WHERE connection_id = ? ORDER BY id DESC LIMIT 1", (r["id"],)
    ).fetchone()
    letter = conn.execute(
        "SELECT MAX(id) FROM messages WHERE connection_id = ? AND sender_id = ?", (r["id"], other_id)
    ).fetchone()[0]
    return {
        "id": r["id"],
        "other": users.public(conn, other_id),
        "real": users.is_real(conn, other_id),
        "incoming": r["target_id"] == user_id,
        "activity": activity_tag(r["activity_key"]),
        "need": need_tag(r["need_key"]),
        "status": r["status"],
        "message": r["message"],
        "created_at": r["created_at"],
        "letter": letter,
        "deep_link_status": link["status"] if link else None,
        "twin_available": users.twin_available(conn, other_id),
    }


def _owned(conn, user_id: int, connection_id: int) -> sqlite3.Row:
    r = conn.execute(
        "SELECT * FROM connections WHERE id = ? AND ? IN (requester_id, target_id)",
        (connection_id, user_id),
    ).fetchone()
    if r is None:
        raise not_found("连接")
    return r


def _set_status(conn, connection_id: int, status: str) -> None:
    conn.execute(
        "UPDATE connections SET status = ?, updated_at = ? WHERE id = ?", (status, db.now(), connection_id)
    )


def list_connections(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    found = conn.execute(
        "SELECT * FROM connections WHERE ? IN (requester_id, target_id) ORDER BY id DESC", (user_id,)
    ).fetchall()
    return [_connection(conn, user_id, r) for r in found]


def get(conn: sqlite3.Connection, user_id: int, connection_id: int) -> dict:
    return _connection(conn, user_id, _owned(conn, user_id, connection_id))


def request(
    conn: sqlite3.Connection, user_id: int, target_user_id: int, activity_key: str, need_key: str, message: str
) -> dict:
    _refuse_existing(conn, user_id, target_user_id)
    if not matching.is_match(conn, user_id, target_user_id, activity_key, need_key):
        raise api_error(409, "not_matched", "你们目前不在同一个匹配里，请刷新匹配后再试。")
    return _create(conn, user_id, target_user_id, activity_key, need_key, message)


def _refuse_existing(conn, user_id: int, target_user_id: int) -> None:
    if pairs.is_live(conn, user_id, target_user_id):
        raise api_error(409, "already_connected", "你们已经连接，或正在等对方回应。")


def hello(conn: sqlite3.Connection, user_id: int, target_user_id: int, message: str) -> dict:
    """向现场的真人打个招呼。不需要先匹配，但要对方答应才能说话。"""
    if user_id == target_user_id or not users.is_real(conn, target_user_id):
        raise not_found("这个人")
    _refuse_existing(conn, user_id, target_user_id)
    return _create(conn, user_id, target_user_id, "", "", message)


def _create(conn, user_id: int, target_user_id: int, activity_key: str, need_key: str, message: str) -> dict:
    now = db.now()
    created = conn.execute(
        """INSERT INTO connections
             (requester_id, target_id, activity_key, need_key, status, message, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)""",
        (user_id, target_user_id, activity_key, need_key, message, now, now),
    )
    return get(conn, user_id, created.lastrowid)


def simulate_response(conn: sqlite3.Connection, user_id: int, connection_id: int, accept: bool) -> dict:
    r = _owned(conn, user_id, connection_id)
    if r["requester_id"] != user_id:
        raise api_error(403, "not_requester", "只有发起连接的一方可以演示对方的回应。")
    refuse_simulating_real(conn, r["target_id"])
    if r["status"] != "pending":
        raise api_error(409, "not_pending", "这条连接已经有结果了。")
    _set_status(conn, connection_id, "accepted" if accept else "declined")
    return get(conn, user_id, connection_id)


def refuse_simulating_real(conn, other_id: int) -> None:
    if users.is_real(conn, other_id):
        raise api_error(403, "real_person", "对方是现场的真人，只能等他自己回应。")


def respond(conn: sqlite3.Connection, user_id: int, connection_id: int, accept: bool) -> dict:
    """收到招呼的人自己决定。"""
    r = _owned(conn, user_id, connection_id)
    if r["target_id"] != user_id:
        raise api_error(403, "not_yours_to_answer", "要等对方回应。")
    if r["status"] != "pending":
        raise api_error(409, "not_pending", "这条连接已经有结果了。")
    _set_status(conn, connection_id, "accepted" if accept else "declined")
    return get(conn, user_id, connection_id)


def close(conn: sqlite3.Connection, user_id: int, connection_id: int) -> dict:
    r = _owned(conn, user_id, connection_id)
    if r["status"] not in ("pending", "accepted"):
        raise api_error(409, "already_closed", "这条连接已经结束了。")
    _set_status(conn, connection_id, "closed")
    hooks.emit("connection_closed", conn, connection_id=connection_id)
    return get(conn, user_id, connection_id)


def _message(user_id: int, r: sqlite3.Row) -> dict:
    return {
        "id": r["id"],
        "sender_id": r["sender_id"],
        "mine": r["sender_id"] == user_id,
        "body": r["body"],
        "simulated": bool(r["simulated"]),
        "created_at": r["created_at"],
    }


def list_messages(conn: sqlite3.Connection, user_id: int, connection_id: int) -> list[dict]:
    _owned(conn, user_id, connection_id)
    found = conn.execute("SELECT * FROM messages WHERE connection_id = ? ORDER BY id", (connection_id,))
    return [_message(user_id, r) for r in found]


def send_message(conn: sqlite3.Connection, user_id: int, connection_id: int, body: str) -> dict:
    r = _owned(conn, user_id, connection_id)
    if r["status"] != "accepted":
        raise api_error(409, "not_connected", "连接建立之后才能写信。")
    other_id = r["target_id"] if r["requester_id"] == user_id else r["requester_id"]
    message = _message(user_id, _add_message(conn, connection_id, user_id, body, 0))
    if users.is_real(conn, other_id):
        return {"message": message, "simulated_reply": None}
    round_index = conn.execute(
        "SELECT COUNT(*) FROM messages WHERE connection_id = ? AND simulated = 1", (connection_id,)
    ).fetchone()[0]
    return {
        "message": message,
        "simulated_reply": _message(
            user_id,
            _add_message(conn, connection_id, other_id, _reply(r["activity_key"], r["need_key"], round_index), 1),
        ),
    }


def _add_message(conn, connection_id: int, sender_id: int, body: str, simulated: int) -> sqlite3.Row:
    created = conn.execute(
        "INSERT INTO messages (connection_id, sender_id, body, simulated, created_at) VALUES (?, ?, ?, ?, ?)",
        (connection_id, sender_id, body, simulated, db.now()),
    )
    return conn.execute("SELECT * FROM messages WHERE id = ?", (created.lastrowid,)).fetchone()


def _reply(activity_key: str, need_key: str, round_index: int) -> str:
    about_activity, about_need = ACTIVITY_REPLIES[activity_key], NEED_REPLIES[need_key]
    script = (about_activity[0], about_need[0], about_activity[1], about_need[1])
    return script[round_index] if round_index < len(script) else LAST_REPLY
