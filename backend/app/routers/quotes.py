from fastapi import APIRouter

from ..deps import Conn, Me
from ..services import quotes

router = APIRouter(tags=["quotes"])


@router.get("/quotes/today")
def today(conn: Conn, user_id: Me):
    """还有好些事没做时的一句打气话，一天一句；不合适的时候 quote 为 null。"""
    return {"quote": quotes.for_year(conn, user_id)}


@router.get("/items/{item_id}/quote")
def quote(item_id: int, conn: Conn, user_id: Me, skip: str = ""):
    """skip 是看过的句子 id，用逗号隔开；没有合适的句子时 quote 为 null。"""
    seen = {part.strip() for part in skip.split(",") if part.strip()}
    return {"quote": quotes.for_item(conn, user_id, item_id, seen)}
