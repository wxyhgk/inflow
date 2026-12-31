"""把 abilities/ 里的能力通过 MCP（stdio）提供给 AI 客户端。

在 backend/ 目录运行：python -m app.mcp_server
只读写本机数据库，不监听端口。接上客户端以后，能力的返回内容会交给那个客户端。
"""

import functools
import inspect
from typing import Any

from fastapi import HTTPException
from mcp.server.fastmcp import FastMCP
from mcp.server.fastmcp.exceptions import ToolError
from mcp.types import ToolAnnotations

from . import db, deps, seed
from .abilities import Ability, load


def _tool(ability: Ability):
    """补上连接、本人和事务，并把前两个参数从对外的参数表里去掉。"""

    @functools.wraps(ability.run)
    def call(**args):
        conn = db.connect()
        try:
            result = ability.run(conn, deps.owner(conn), **args)
            conn.commit()
            return result
        except HTTPException as error:
            conn.rollback()
            raise ToolError(error.detail["message"]) from error
        finally:
            conn.close()

    signature = inspect.signature(ability.run)
    call.__signature__ = signature.replace(parameters=list(signature.parameters.values())[2:], return_annotation=dict[str, Any])
    return call


def build() -> FastMCP:
    server = FastMCP("lifelist", instructions="inflow 本地原型：记录做过的事和想做的事。人物与初始数据均为虚构。")
    for ability in load():
        server.add_tool(
            _tool(ability),
            name=ability.name,
            description=ability.description,
            structured_output=True,
            annotations=ToolAnnotations(readOnlyHint=not ability.writes, destructiveHint=False, openWorldHint=False),
        )
    return server


def prepare() -> None:
    conn = db.connect()
    try:
        db.init_db(conn)
        if db.is_empty(conn):
            seed.seed(conn)
        conn.commit()
    finally:
        conn.close()


if __name__ == "__main__":
    prepare()
    build().run("stdio")
