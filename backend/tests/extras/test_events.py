import asyncio

from app import db
from app.routers.events import changes


def test_a_commit_from_anywhere_is_announced(conn):
    class Page:
        async def is_disconnected(self):
            return False

    async def listen():
        stream = changes(Page())
        assert "retry" in await anext(stream)
        other = db.connect()  # 相当于另一个进程
        other.execute("UPDATE items SET note = '改了' WHERE id = 1")
        other.commit()
        other.close()
        message = await asyncio.wait_for(anext(stream), 3)
        await stream.aclose()
        return message

    assert "event: change" in asyncio.run(listen())
