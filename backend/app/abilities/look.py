"""查看：做成的事，和还想做的事。"""

from .. import clock
from ..services import items
from . import ability


@ability("看某一年做成了哪些事，按完成的先后排列。不传 year 就是今年。")
def read_tree(conn, user_id, year: int | None = None) -> dict:
    year = year or clock.current_year()
    done = [i for i in items.list_items(conn, user_id, "done") if i["completed_on"].startswith(f"{year}-")]
    done.sort(key=lambda i: (i["completed_on"], i["id"]))
    return {
        "year": year,
        "count": len(done),
        "items": [{"id": i["id"], "title": i["title"], "completed_on": i["completed_on"]} for i in done],
    }


@ability("看还没做、以后想做的事。")
def list_wishes(conn, user_id) -> dict:
    return {"items": [{"id": i["id"], "title": i["title"], "target_year": i["target_year"]} for i in items.list_items(conn, user_id, "open")]}
