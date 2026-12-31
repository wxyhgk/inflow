import argparse
import asyncio
import fcntl
import logging
import os
import pkgutil
import signal
import sys
from importlib import import_module
from pathlib import Path

from . import platforms
from .api import LifeList
from .base import Channel, Stop
from .hub import Hub, stdin
from .store import Store
from .talk import Talk

HERE = Path(__file__).resolve().parent
TAKEN = 75  # 已经有一个在跑


def only_one(data: Path, name: str):
    """同一个号两边一起收，消息会一边一半。返回的文件要一直开着。"""
    data.mkdir(mode=0o700, parents=True, exist_ok=True)
    lock = open(data / f"{name}.lock", "w")  # noqa: SIM115
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print(f"已经有一个 {name} 机器人在跑了。", file=sys.stderr)
        sys.exit(TAKEN)
    return lock


async def serve(channels: list[Channel], data: Path, backend: str) -> None:
    signal.signal(signal.SIGINT, signal.SIG_IGN)  # Ctrl+C 由后端处理，它退出时这里跟着退出
    store, api = Store(data / "channels.db"), LifeList(backend)
    answers = {c.name: Talk(api, store, c.name, c.label).answer for c in channels}
    try:
        await Hub({c.name: c for c in channels}, store).run(answers, await stdin())
    finally:
        await api.close()
        store.close()


async def main() -> None:
    names = sorted(m.name for m in pkgutil.iter_modules(platforms.__path__))
    parser = argparse.ArgumentParser(prog="python3 -m channels")
    parser.add_argument("platform", choices=[*names, "serve"], help="serve 由后端启动，不用自己运行")
    parser.add_argument("--login", action="store_true", help="扫码绑定，只有微信需要")
    parser.add_argument("--backend", default=os.environ.get("LIFELIST_URL", "http://127.0.0.1:8000"))
    parser.add_argument("--data", type=Path, default=HERE / "data", help="凭据和令牌放在哪里")
    args = parser.parse_args()

    if args.platform == "serve":
        every = [import_module(f".platforms.{name}", __package__).Platform(args.data) for name in names]
        channels = [c for c in every if c.scannable]
        locks = [only_one(args.data, c.name) for c in channels]  # noqa: F841
        await serve(channels, args.data, args.backend)
        return
    channel = import_module(f".platforms.{args.platform}", __package__).Platform(args.data)
    if args.login:
        await channel.login()
        return
    lock = only_one(args.data, channel.name) if channel.scannable else None  # noqa: F841
    store, api = Store(args.data / "channels.db"), LifeList(args.backend)
    try:
        await channel.run(Talk(api, store, channel.name, channel.label).answer)
    finally:
        await api.close()
        store.close()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", stream=sys.stderr)
    logging.getLogger("httpx").setLevel(logging.WARNING)  # 它会把带用户标识的网址写进日志
    try:
        asyncio.run(main())
    except Stop as stop:
        sys.exit(str(stop))
    except KeyboardInterrupt:
        pass
