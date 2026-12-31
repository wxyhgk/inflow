"""记录：做过的事，和以后想做的事。"""

from ..services import items
from . import ability


@ability("记下一件今年已经做成的事，它会在首页长出来。title 用本人的原话，简短。", writes=True)
def record_done(conn, user_id, title: str, note: str = "") -> dict:
    return items.create_item(conn, user_id, title, note, status="done")


@ability("记下一件还没做、以后想做的事。", writes=True)
def add_wish(conn, user_id, title: str, note: str = "") -> dict:
    return items.create_item(conn, user_id, title, note)
