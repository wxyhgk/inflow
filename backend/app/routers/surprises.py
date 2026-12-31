from fastapi import APIRouter

from ..deps import Conn, Me
from ..services import surprises

router = APIRouter(prefix="/bonds/{bond_id}/surprises", tags=["surprises"])


@router.get("")
def all_of(bond_id: int, conn: Conn, user_id: Me):
    return {"surprises": surprises.of_bond(conn, user_id, bond_id)}


@router.post("", status_code=201)
def wrap(bond_id: int, conn: Conn, user_id: Me):
    return surprises.wrap(conn, user_id, bond_id)


@router.post("/{surprise_id}/open")
def unwrap(bond_id: int, surprise_id: int, conn: Conn, user_id: Me):
    return surprises.unwrap(conn, user_id, bond_id, surprise_id)
