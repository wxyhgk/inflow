"""启动本地演示：python run.py [--port 8000] [--reset]。只监听本机。

python run.py --lan：黑客松现场用。同一个 Wi-Fi 下的手机、板子、电脑都能直接用，自动发现，没有登录。
python run.py --board：另开一个窗口运行，给局域网里的开发板用，只有 /board 接口，要配对密钥。
"""

import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "backend"))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int)
    parser.add_argument("--board", action="store_true", help="启动开发板入口（默认 0.0.0.0:8001），而不是网页")
    parser.add_argument("--lan", action="store_true", help="对同一个 Wi-Fi 开放，没有登录，只在可信的网络里用")
    parser.add_argument("--host", help="只用于 --board；填 127.0.0.1 就只让本机连接")
    parser.add_argument("--bots", action="store_true", help="同时启动微信和 QQ 机器人，在网页的 #/bots 扫码")
    parser.add_argument("--reset", action="store_true", help="启动前恢复虚构演示数据")
    args = parser.parse_args()
    if args.board and args.reset:
        parser.error("--reset 只能和网页服务一起用")
    if args.board and args.lan:
        parser.error("--lan 已经包含开发板接口，不用再加 --board")
    if args.board and args.bots:
        parser.error("--bots 只能和网页服务一起用")
    if args.host and not args.board:
        parser.error("网页服务没有登录，只能监听本机；要给同一个 Wi-Fi 用请加 --lan")
    port = args.port or (8001 if args.board else 8000)

    os.environ["LIFELIST_LAN"] = "1" if args.lan else "0"

    os.environ.setdefault("LIFELIST_MODELS", "1")  # 本机模型，用到才加载；不想用就设成 0

    if args.bots:
        os.environ["LIFELIST_BOTS"] = str(port)  # 机器人从这个端口记事

    import uvicorn
    from app import config, db, seed

    config.db_path().parent.mkdir(parents=True, exist_ok=True)
    if args.reset:
        conn = db.connect()
        db.init_db(conn)
        seed.reset_and_seed(conn)
        conn.commit()
        conn.close()
    if args.board:
        from app import board

        host = args.host or "0.0.0.0"
        print(f"开发板入口：{host}:{port}，配对密钥 {board.token()}")
        uvicorn.run(board.app, host=host, port=port, timeout_graceful_shutdown=1)
        return
    if args.lan:
        from app import beacon, safe

        with beacon.announced(port) as found:
            print(f"局域网已开放：http://{beacon.address()}:{port}" + ("，手机和板子会自动找到" if found else ""))
            print("同一个 Wi-Fi 下的任何人都能查看和修改清单，用完请按 Ctrl+C 停止。")
            os.environ["LIFELIST_PORT"] = str(port)
            safe.run(port, port + 443)  # 8000 → 8443
        return
    print(f"打开 http://127.0.0.1:{port}")
    uvicorn.run("app.main:app", host="127.0.0.1", port=port, timeout_graceful_shutdown=1)


if __name__ == "__main__":
    main()
