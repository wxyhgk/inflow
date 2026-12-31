"""模拟一块开发板：走和真板子完全一样的接口，只用标准库。

python3 board/fake_board.py --url http://127.0.0.1:8000                     run.py --lan 时，不要密钥
python3 board/fake_board.py --url http://127.0.0.1:8001 --token 配对密钥    run.py --board 时
python3 board/fake_board.py --url … --save 屏幕.png                        把现在的整屏存成图片就退出

输入：单击 双击 左滑 右滑 抬起 放下 静音；「录音 某个.wav」边读边传一段录音；
其它话当作「按住说的一件事」，前面加 ? 当作命令或回答。加上 --picture 屏幕.png，每次变化都会重存一遍。
"""

import argparse
import http.client
import json
import struct
import threading
import time
import urllib.error
import urllib.request
import urllib.parse
import uuid
import wave
import zlib
from collections.abc import Iterator

WIDTH, HEIGHT = 240, 320
KEYS = {"单击": "tap", "双击": "double_tap", "左滑": "swipe_left", "右滑": "swipe_right", "抬起": "raise", "放下": "lower", "静音": "mute"}


class Board:
    def __init__(self, url: str, token: str):
        self.url, self.token = url, token

    def call(self, path: str, body: dict | None = None) -> dict:
        headers = {"Authorization": f"Bearer {self.token}", "Content-Type": "application/json"}
        if body is not None:
            headers["X-Request-Id"] = uuid.uuid4().hex
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(self.url + path, data=data, headers=headers)
        for attempt in (1, 2, 3):
            try:
                with urllib.request.urlopen(request, timeout=35) as reply:
                    return json.load(reply)
            except urllib.error.HTTPError:
                raise
            except OSError:
                if body is None or attempt == 3:
                    raise
                time.sleep(attempt)  # 同一个编号重发，服务端不会重复记

    def screen(self, rev: str = "", said: str = "") -> bytes:
        """画好的整屏，和真板子读到的字节一样。"""
        request = urllib.request.Request(
            f"{self.url}/board/screen?rev={rev}&said={said}", headers={"Authorization": f"Bearer {self.token}"}
        )
        with urllib.request.urlopen(request, timeout=35) as reply:
            return reply.read()

    def speak(self, path: str, kind: str = "moment", pace: float = 1) -> dict:
        """像真板子那样边录边传：先发不知道总长的文件头，再一小段一小段发。pace=0 就不等。"""

        def pieces() -> Iterator[bytes]:
            with wave.open(path) as sound:
                rate = sound.getframerate()
                form = struct.pack("<IHHIIHH", 16, 1, sound.getnchannels(), rate, rate * 2, 2, 16)
                yield b"RIFF" + b"\xff" * 4 + b"WAVEfmt " + form + b"data" + b"\xff" * 4
                while piece := sound.readframes(rate // 10):
                    yield piece
                    time.sleep(0.1 * pace)

        where = urllib.parse.urlsplit(self.url)
        line = http.client.HTTPConnection(where.hostname, where.port, timeout=90)
        try:
            line.request("POST", f"/board/voice?kind={kind}", body=pieces(), encode_chunked=True, headers={
                "Authorization": f"Bearer {self.token}", "Content-Type": "audio/wav",
                "Transfer-Encoding": "chunked", "X-Request-Id": uuid.uuid4().hex,
            })
            reply = line.getresponse()
            data = json.load(reply)
        finally:
            line.close()
        if reply.status != 200:
            raise OSError(data["detail"]["message"] if isinstance(data["detail"], dict) else data["detail"])
        return data

    def press(self, line: str) -> dict:
        if line.startswith("录音 "):
            return self.speak(line[3:].strip())
        if line in KEYS:
            return self.call("/board/events", {"kind": KEYS[line]})
        kind = "voice" if line[0] in "?？" else "moment"
        return self.call("/board/events", {"kind": kind, "text": line.lstrip("?？ ")})

    def watch(self, show) -> None:
        """真板子也这样：一直挂着长轮询，断了就等一等再连。"""
        seen, pause = "", 1
        while True:
            try:
                state = self.call(f"/board/state?seen={seen}&wait=25")
                pause = 1
                if state["rev"] != seen:
                    seen = state["rev"]
                    show(state)
            except (OSError, ValueError) as error:
                if isinstance(error, urllib.error.HTTPError) and error.code == 401:
                    print("配对密钥不对。")
                    return
                time.sleep(pause)
                pause = min(pause * 2, 30)


def png(rgb565: bytes) -> bytes:
    """RGB565（低字节在前）变成 PNG，只为在电脑上看一眼。"""
    rows = []
    for y in range(HEIGHT):
        values = struct.unpack_from(f"<{WIDTH}H", rgb565, y * WIDTH * 2)
        rows.append(b"\0" + b"".join(
            bytes(((v >> 11) * 255 // 31, (v >> 5 & 63) * 255 // 63, (v & 31) * 255 // 31)) for v in values
        ))

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    head = struct.pack(">IIBBBBB", WIDTH, HEIGHT, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(b"".join(rows))) + chunk(b"IEND", b"")


def save(path: str, pixels: bytes) -> None:
    with open(path, "wb") as f:
        f.write(png(pixels))


def draw(state: dict) -> None:
    s = state["screen"]
    print(f"\n  ( {s['title']} | {s['body']} | {s['hint']} )", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--url", default="http://127.0.0.1:8001")
    parser.add_argument("--token", default="", help="run.py --lan 时不用填")
    parser.add_argument("--save", metavar="PNG", help="把现在的整屏存成图片就退出")
    parser.add_argument("--picture", metavar="PNG", help="屏幕每次变化都存成图片")
    args = parser.parse_args()
    board = Board(args.url, args.token)
    if args.save:
        save(args.save, board.screen())
        return

    def show(state: dict) -> None:
        draw(state)
        if args.picture:
            save(args.picture, board.screen(state["rev"]))

    threading.Thread(target=board.watch, args=(show,), daemon=True).start()
    try:
        while True:
            line = input().strip()
            if line:
                try:
                    reply = board.press(line)
                    print("  播报：", reply["spoken"], f"[{reply['icon']}]" if reply["icon"] else "")
                except OSError as error:
                    print("  没连上：", error)
    except (EOFError, KeyboardInterrupt):
        pass


if __name__ == "__main__":
    main()
