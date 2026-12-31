import sqlite3

from .. import clock, db, hooks
from ..catalog import ACTIVITIES, need_tag
from ..errors import api_error, not_found
from . import media, needs, scenes

EDITABLE = ("title", "note", "status", "regret_level", "target_year", "activity_key")

SELECT = """
SELECT i.*, e.id AS exp_id, e.status AS exp_status, e.confirmed_need AS exp_need
FROM items i
LEFT JOIN explorations e ON e.id = (
    SELECT MAX(id) FROM explorations WHERE item_id = i.id AND status != 'abandoned'
)
WHERE i.user_id = ?
"""


def clean_text(value: str, limit: int, what: str, *, required: bool = True) -> str:
    """设备会绕过路由直接调用服务，所以文本在这里校验。"""
    value = value.strip()
    if required and not value:
        raise api_error(422, "text_required", f"{what}不能为空。")
    if len(value) > limit:
        raise api_error(422, "text_too_long", f"{what}最多 {limit} 个字。")
    return value


def _item(conn: sqlite3.Connection, r: sqlite3.Row) -> dict:
    exploration = None
    if r["exp_id"] is not None:
        need = need_tag(r["exp_need"]) if r["exp_need"] else None
        exploration = {"id": r["exp_id"], "status": r["exp_status"], "need": need}
    return {
        "id": r["id"],
        "title": r["title"],
        "note": r["note"],
        "status": r["status"],
        "regret_level": r["regret_level"],
        "target_year": r["target_year"],
        "activity_key": r["activity_key"],
        "activity_label": ACTIVITIES.get(r["activity_key"]),
        "completed_on": r["completed_on"],
        "created_at": r["created_at"],
        "exploration": exploration,
        "scene": scenes.of_item(conn, r["id"], r["title"]),
        "media": media.of_item(conn, r["id"]),
    }


def list_items(
    conn: sqlite3.Connection, user_id: int, status: str | None = None, year: int | None = None
) -> list[dict]:
    sql, args = SELECT, [user_id]
    if status is not None:
        sql += " AND i.status = ?"
        args.append(status)
    if year is not None:
        sql += " AND i.target_year = ?"
        args.append(year)
    sql += " ORDER BY i.status = 'done', i.regret_level DESC, i.completed_on DESC, i.id DESC"
    return [_item(conn, r) for r in conn.execute(sql, args)]


def summary(conn: sqlite3.Connection, user_id: int) -> dict:
    done, open_ = conn.execute(
        "SELECT COUNT(*) FILTER (WHERE status = 'done'), COUNT(*) FILTER (WHERE status = 'open')"
        " FROM items WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    return {"done": done, "open": open_, "regrets_this_year": len(regrets(conn, user_id))}


def regrets(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    """今年没做成、并且感到遗憾的事，最遗憾的在前。新的一年还没有时，先从去年留下的开始，跨年那天才不会突然变空。"""
    for year in (clock.current_year(), clock.current_year() - 1):
        found = [i for i in list_items(conn, user_id, status="open", year=year) if i["regret_level"] >= 1]
        if found:
            return found
    return []


def get_item(conn: sqlite3.Connection, user_id: int, item_id: int) -> dict:
    found = conn.execute(SELECT + " AND i.id = ?", (user_id, item_id)).fetchone()
    if found is None:
        raise not_found("事项")
    return _item(conn, found)


def _support_first(*texts: str) -> None:
    """小树、清单、设备和 MCP 都从这里记事，求助提示放在这里才不会漏。"""
    if needs.needs_support("\n".join(texts)):
        raise api_error(422, "support_notice", needs.SUPPORT_NOTICE)


def create_item(
    conn: sqlite3.Connection,
    user_id: int,
    title: str,
    note: str = "",
    status: str = "open",
    regret_level: int = 0,
    target_year: int | None = None,
    activity_key: str | None = None,
) -> dict:
    _support_first(title, note)
    done = status == "done"
    cursor = conn.execute(
        "INSERT INTO items (user_id, title, note, status, regret_level, target_year,"
        " activity_key, completed_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            user_id,
            clean_text(title, 80, "标题"),
            clean_text(note, 1000, "备注", required=False),
            status,
            0 if done else regret_level,
            clock.current_year() if target_year is None else target_year,
            activity_key,
            clock.today().isoformat() if done else None,
            db.now(),
        ),
    )
    return get_item(conn, user_id, cursor.lastrowid)


def update_item(conn: sqlite3.Connection, user_id: int, item_id: int, changes: dict) -> dict:
    before = get_item(conn, user_id, item_id)
    if not changes.keys() <= set(EDITABLE):
        raise api_error(422, "field_not_editable", "有不能修改的字段。")

    after = {key: before[key] for key in EDITABLE} | changes
    _support_first(*(after[key] for key in ("title", "note") if after[key] != before[key]))
    after["title"] = clean_text(after["title"], 80, "标题")
    after["note"] = clean_text(after["note"], 1000, "备注", required=False)
    completed_on = None
    if after["status"] == "done":
        after["regret_level"] = 0
        completed_on = before["completed_on"] or clock.today().isoformat()

    conn.execute(
        "UPDATE items SET title = :title, note = :note, status = :status,"
        " regret_level = :regret_level, target_year = :target_year,"
        " activity_key = :activity_key, completed_on = :completed_on WHERE id = :id",
        {**after, "completed_on": completed_on, "id": item_id},
    )
    hooks.emit(
        "item_changed", conn, item_id=item_id, user_id=user_id,
        done=after["status"] == "done", same_wish=after["activity_key"] == before["activity_key"],
    )
    return get_item(conn, user_id, item_id)


def delete_item(conn: sqlite3.Connection, user_id: int, item_id: int) -> None:
    """相关探索、回答和匹配资料随外键一并删除。"""
    get_item(conn, user_id, item_id)
    conn.execute("DELETE FROM items WHERE id = ?", (item_id,))
