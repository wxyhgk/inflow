from fastapi import APIRouter

from ..deps import Conn, Me
from ..services import neighbours

router = APIRouter(tags=["neighbours"])


@router.get("/neighbours")
def list_neighbours(conn: Conn, user_id: Me):
    return {"neighbours": neighbours.of(conn, user_id)}
