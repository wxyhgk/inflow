from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse

from . import config, db, parts, routers, seed
from .hosts import LocalOnly
from .services import insight


@asynccontextmanager
async def lifespan(_: FastAPI):
    conn = db.connect()
    try:
        db.init_db(conn)
        if db.is_empty(conn):
            seed.seed(conn)
        conn.commit()
    finally:
        conn.close()
    stop = insight.start()
    for module in features:  # 有准备工作的功能自己写一个 prepare()
        if hasattr(module, "prepare"):
            module.prepare()
    yield
    stop.set()


app = FastAPI(title="inflow × StopWatch 本地原型", lifespan=lifespan)
app.add_middleware(LocalOnly)  # 没有登录，默认只接受本机的请求

features = parts.load(routers)
for module in features:
    app.include_router(module.router, prefix="/api")
if config.lan():
    from . import board

    app.include_router(board.router)  # 板子也走同一个端口，少填一个地址


@app.get("/{path:path}", include_in_schema=False)
def frontend(path: str):
    if path == "api" or path.startswith("api/"):
        raise HTTPException(404, {"code": "not_found", "message": "没有这个接口。"})
    root = config.FRONTEND_DIST.resolve()
    target = (root / (path or "index.html")).resolve()
    if target.is_relative_to(root) and target.is_file():
        return FileResponse(target, headers={"Cache-Control": "no-cache"})
    if path in ("", "index.html"):
        return HTMLResponse("<p>前端还没有构建，请先按 README 运行构建命令。</p>", status_code=503)
    raise HTTPException(404, {"code": "not_found", "message": "没有这个页面。"})
