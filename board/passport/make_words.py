"""把固件自己要说的几句中文画成小图，写进 words.h。改了下面的字再运行一次：

python3 board/passport/make_words.py

板子没有中文字库，平时整屏都由电脑画好；只有还没连上电脑和正在录音时，才用得到这几句。
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "backend"))

from app.pen import Pen  # noqa: E402

WORDS = {
    "Wifi": ("正在连 Wi-Fi", 26),
    "WifiMore": ("要 2.4 GHz 的网络", 17),
    "Finding": ("正在找电脑", 28),
    "FindingMore": ("连同一个 Wi-Fi", 17),
    "Offline": ("连不上电脑", 28),
    "OfflineMore": ("会自己再试", 17),
    "Listening": ("在听", 40),
    "ListeningMore": ("松开就记下", 18),
    "Thinking": ("听到了", 36),
    "ThinkingMore": ("正在写下来", 18),
    "Failed": ("没记上", 34),
    "FailedMore": ("再说一次", 18),
    "NoMic": ("麦克风没启动", 26),
    "NoMicMore": ("关机再开一次", 17),
}


def bitmap(text: str, size: int) -> tuple[int, int, bytes]:
    """一个点一位，高位在左，每行凑满整字节：Adafruit 的 drawBitmap 要这样。"""
    with Pen(240, 64) as pen:
        width, height = int(pen.width_of(text, size)) + 3, int(size * 1.3)
        pen.rect(0, 0, 240, 64, "#FFFFFF")
        pen.text(text, 1, height / 2, size, "#000000")
        ink = pen.pixels()[::4]
    rows = bytearray()
    for y in range(height):
        bits = "".join("1" if v < 128 else "0" for v in ink[y * 240 : y * 240 + width])
        rows += int(bits.ljust(-(-width // 8) * 8, "0"), 2).to_bytes(-(-width // 8))
    return width, height, bytes(rows)


def main() -> None:
    out = [
        "// 由 make_words.py 生成，不要手改。",
        "#pragma once",
        "#include <Arduino.h>",
        "",
        "struct Words {",
        "  int16_t width, height;",
        "  const uint8_t* bits;",
        "};",
    ]
    for name, (text, size) in WORDS.items():
        width, height, bits = bitmap(text, size)
        out += ["", f"// {text}", f"const uint8_t bits{name}[] PROGMEM = {{"]
        out += ["  " + ",".join(f"0x{b:02x}" for b in bits[i : i + 24]) + "," for i in range(0, len(bits), 24)]
        out += ["};", f"const Words words{name} = {{{width}, {height}, bits{name}}};"]
    (HERE / "words.h").write_text("\n".join(out) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
