import json
import sqlite3

from .. import db, hooks
from ..catalog import NEEDS, need_tag
from ..errors import api_error, not_found
from . import items, needs

TOTAL_STEPS = 3

# 问感受，不问「为什么没做到」：追问原因容易变成自责。
QUESTIONS = {
    1: "想象一下，「{title}」今年已经做成了。那一刻，身边有谁？你心里是什么感觉？",
    2: "是什么让「{title}」一直没有发生？不用怪自己，说说每次想起它时的心情就好。",
    3: "「{title}」没有发生，你最舍不得的是什么？",
}



def _load(conn: sqlite3.Connection, user_id: int, exploration_id: int) -> sqlite3.Row:
    found = conn.execute(
        "SELECT e.*, i.title AS item_title, i.activity_key FROM explorations e"
        " JOIN items i ON i.id = e.item_id WHERE e.id = ? AND e.user_id = ?",
        (exploration_id, user_id),
    ).fetchone()
    if found is None:
        raise not_found("探索")
    return found


def _load_active(conn: sqlite3.Connection, user_id: int, exploration_id: int) -> sqlite3.Row:
    e = _load(conn, user_id, exploration_id)
    if e["status"] != "active":
        raise api_error(409, "not_active", "这次探索已经结束了。")
    return e


def _refuse_if_support(e: sqlite3.Row) -> None:
    if e["support_flag"]:
        raise api_error(409, "support_first", "探索已经停下。请先联系你信任的人或当地的紧急服务。")


def _question(e: sqlite3.Row) -> str | None:
    if e["status"] != "active" or e["support_flag"] or e["step"] > TOTAL_STEPS:
        return None
    return QUESTIONS[e["step"]].format(title=e["item_title"])


def _answers(conn: sqlite3.Connection, exploration_id: int) -> list[dict]:
    return db.rows(
        conn.execute(
            "SELECT step, question, answer FROM exploration_answers"
            " WHERE exploration_id = ? ORDER BY step",
            (exploration_id,),
        )
    )


def get(conn: sqlite3.Connection, user_id: int, exploration_id: int) -> dict:
    e = _load(conn, user_id, exploration_id)
    return {
        "id": e["id"],
        "item_id": e["item_id"],
        "item_title": e["item_title"],
        "activity_key": e["activity_key"],
        "status": e["status"],
        "step": e["step"],
        "total_steps": TOTAL_STEPS,
        "question": _question(e),
        "answers": _answers(conn, exploration_id),
        "candidates": json.loads(e["candidates_json"]),
        "confirmed_need": need_tag(e["confirmed_need"]) if e["confirmed_need"] else None,
        "statement": e["statement"],
        "support_notice": needs.SUPPORT_NOTICE if e["support_flag"] else None,
    }


def _start(conn: sqlite3.Connection, user_id: int, item_id: int) -> int:
    item = items.get_item(conn, user_id, item_id)
    if item["status"] != "open":
        raise api_error(409, "item_done", "这件事已经完成了，不需要再从遗憾出发。")
    if item["exploration"]:
        return item["exploration"]["id"]
    now = db.now()
    # 标题会被放进问题里。若它本身就是求助，不能再问「想象已经做成了」。
    flagged = needs.needs_support(f"{item['title']}。{item['note']}")
    cursor = conn.execute(
        "INSERT INTO explorations (user_id, item_id, status, support_flag, created_at, updated_at)"
        " VALUES (?, ?, 'active', ?, ?, ?)",
        (user_id, item_id, int(flagged), now, now),
    )
    return cursor.lastrowid


def start(conn: sqlite3.Connection, user_id: int, item_id: int) -> dict:
    exploration_id = _start(conn, user_id, item_id)
    hooks.emit("exploration_started", conn, user_id=user_id, exploration_id=exploration_id)
    return get(conn, user_id, exploration_id)


def answer(
    conn: sqlite3.Connection, user_id: int, exploration_id: int, text: str, step: int | None = None
) -> dict:
    """step 是作答时看到的题号；大屏和设备可能同时在答，题目已经变了就不能记到下一题上。"""
    e = _load_active(conn, user_id, exploration_id)
    _refuse_if_support(e)
    if e["step"] > TOTAL_STEPS:
        raise api_error(409, "answers_complete", "三个问题都答完了，请确认你的需求。")
    if step is not None and step != e["step"]:
        raise api_error(409, "step_changed", "这个问题刚刚已经在别处答过了，现在是下一个问题。")
    text = items.clean_text(text, 1000, "回答")
    now = db.now()
    conn.execute(
        "INSERT INTO exploration_answers (exploration_id, step, question, answer, created_at)"
        " VALUES (?, ?, ?, ?, ?)",
        (exploration_id, e["step"], _question(e), text, now),
    )
    if needs.needs_support(text):
        _flag_support(conn, exploration_id)
        return get(conn, user_id, exploration_id)

    candidates = []
    if e["step"] == TOTAL_STEPS:
        candidates = needs.infer([a["answer"] for a in _answers(conn, exploration_id)])
    conn.execute(
        "UPDATE explorations SET step = step + 1, candidates_json = ?, updated_at = ? WHERE id = ?",
        (json.dumps(candidates, ensure_ascii=False), now, exploration_id),
    )
    return get(conn, user_id, exploration_id)


def confirm(
    conn: sqlite3.Connection, user_id: int, exploration_id: int, need_key: str, statement: str = ""
) -> dict:
    e = _load_active(conn, user_id, exploration_id)
    _refuse_if_support(e)
    if e["step"] <= TOTAL_STEPS:
        raise api_error(409, "answers_incomplete", "先回答完三个问题，再确认需求。")
    if need_key not in NEEDS:
        raise api_error(422, "unknown_need", "没有这种需求。")
    statement = items.clean_text(statement, 1000, "想说的话", required=False)
    if needs.needs_support(statement):
        conn.execute(
            "UPDATE explorations SET statement = ? WHERE id = ?", (statement, exploration_id)
        )
        _flag_support(conn, exploration_id)
    else:
        conn.execute(
            "UPDATE explorations SET status = 'confirmed', confirmed_need = ?, statement = ?,"
            " updated_at = ? WHERE id = ?",
            (need_key, statement, db.now(), exploration_id),
        )
    return get(conn, user_id, exploration_id)


def _flag_support(conn: sqlite3.Connection, exploration_id: int) -> None:
    conn.execute(
        "UPDATE explorations SET support_flag = 1, updated_at = ? WHERE id = ?",
        (db.now(), exploration_id),
    )


def abandon(conn: sqlite3.Connection, user_id: int, exploration_id: int) -> dict:
    _load_active(conn, user_id, exploration_id)
    conn.execute(
        "UPDATE explorations SET status = 'abandoned', updated_at = ? WHERE id = ?",
        (db.now(), exploration_id),
    )
    return get(conn, user_id, exploration_id)


def latest_confirmed(conn: sqlite3.Connection, user_id: int) -> dict | None:
    """最近确认、而且事情还没做成的探索；做成了就不再是「想做的事」。"""
    found = conn.execute(
        "SELECT e.id FROM explorations e JOIN items i ON i.id = e.item_id"
        " WHERE e.user_id = ? AND e.status = 'confirmed' AND i.status = 'open'"
        " ORDER BY e.updated_at DESC, e.id DESC LIMIT 1",
        (user_id,),
    ).fetchone()
    return get(conn, user_id, found["id"]) if found else None


@hooks.on("item_changed")
def _stop(conn: sqlite3.Connection, item_id: int, user_id: int, done: bool, same_wish: bool) -> None:
    """「为什么没发生」已不成立，问到一半的探索到此为止；确认过的需求保留。"""
    if done:
        conn.execute(
            "UPDATE explorations SET status = 'abandoned', updated_at = ? WHERE item_id = ? AND status = 'active'",
            (db.now(), item_id),
        )
