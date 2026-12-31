"""给没有中文字库的板子画好整屏：240×320，圆角，RGB565。

只管画，不读数据库，也不决定能不能看：调用的人给什么就画什么。
遮挡时调用的人不能把私人内容交进来，这里再守一道：遮挡就不画做过的事。
"""

from ..errors import api_error
from ..pen import Pen, available

WIDTH, HEIGHT, CORNER = 240, 320, 30
MIDDLE = WIDTH / 2
INK, WHITE = "#1B1D2A", "#FFFFFF"
SUN, CORAL, PINK, SEA, LEAF, GRAPE = "#FFC928", "#FF8A3D", "#FF7FA0", "#4BB4FF", "#3CCB7F", "#A67CFF"
LAMPS = (SUN, PINK, CORAL, WHITE, "#8FD0FF", "#C4A8FF", "#FFDB6B")

# 每页一种底色和一种主色
LOOKS = {
    "clock": ("#DDF0FF", SEA),
    "items": ("#FFF3C9", CORAL),
    "explore": ("#FFE4EB", PINK),
    "match": ("#DDF6E7", LEAF),
    "twin": ("#ECE3FF", GRAPE),
}
SHIELDED = ("#FFDB6B", CORAL)

# 圆屏说的是手势，这块板子只有三个键。没有对应按键的（双击）就不提。
KEYS = {
    "抬起查看": "长按上键 查看",
    "单击下一条": "按 OK 看下一条",
    "单击下一位": "按 OK 看下一位",
    "左滑看同伴": "按下键 看同伴",
    "右滑去探索": "按上键 去探索",
    "左右滑换页": "上下键 换页",
    "说出你的回答": "按住 OK 回答",
    "直接说话": "按住 OK 说话",
}


def hint_for_keys(hint: str) -> str:
    known = [KEYS[part] for part in hint.split() if part in KEYS]
    return known[0] if known else KEYS["左右滑换页"]


def draw(state: dict, grown: list[str], said: str | None = None, lit: bool = False) -> bytes:
    """state 是 /board/state 的内容；grown 是今年做成的事，新的在前；said 是刚说完的回应，lit 是有没有亮起一盏灯。"""
    if not available():
        raise api_error(501, "no_painter", "画中文要用 macOS 自带的画图功能，这台电脑没有。")
    if state["shielded"]:
        grown = []
    with Pen(WIDTH, HEIGHT) as pen:
        if said is not None:
            _lit(pen, said) if lit else _quiet(pen, said)
        elif state["shielded"]:
            _cover(pen, state["screen"])
        elif state["page"] == "clock":
            _home(pen, state["screen"], grown)
        else:
            _words(pen, state["page"], state["screen"])
        if state["muted"]:
            _muted(pen)
        pen.corners(CORNER)
        return rgb565(pen.pixels())


def rgb565(rgba: bytes) -> bytes:
    """每个像素两个字节，低字节在前：正是 ESP32 上 uint16_t 的样子，读进来就能交给 drawRGBBitmap。"""
    red, green, blue = (rgba[i::4] for i in range(3))

    def both(one: bytes, another: bytes) -> bytes:
        return (int.from_bytes(one) | int.from_bytes(another)).to_bytes(len(one))

    high = both(red.translate(_table(lambda v: v & 0xF8)), green.translate(_table(lambda v: v >> 5)))
    low = both(green.translate(_table(lambda v: v << 3 & 0xE0)), blue.translate(_table(lambda v: v >> 3)))
    out = bytearray(len(high) * 2)
    out[::2], out[1::2] = low, high
    return bytes(out)


def _table(change) -> bytes:
    return bytes(change(v) for v in range(256))


# ---- 几种画面 ----


def _cover(pen: Pen, screen: dict) -> None:
    """遮挡：旁人看得见，只有页名和那句通用的话。"""
    ground, _ = SHIELDED
    pen.rect(0, 0, WIDTH, HEIGHT, ground)
    pen.dot(MIDDLE, 118, 74, WHITE, 0.35)
    pen.dot(MIDDLE, 118, 54, WHITE, 0.5)
    _island(pen, MIDDLE, 226, [])
    _center(pen, screen["title"], 42, 17, INK)
    _center(pen, screen["body"], 252, 22, WHITE)
    _foot(pen, screen["hint"], WHITE)


def _home(pen: Pen, screen: dict, grown: list[str]) -> None:
    pen.rect(0, 0, WIDTH, HEIGHT, LOOKS["clock"][0])
    pen.dot(196, 52, 17, SUN)
    pen.dot(196, 52, 26, SUN, 0.3)
    pen.text(screen["title"], 28, 48, 42, INK)
    pen.text(_fit(pen, screen["body"], 15, 184), 29, 82, 15, INK)
    _island(pen, MIDDLE, 207, grown)
    for row, title in enumerate(grown[:2]):
        text = _fit(pen, title, 15, 166)
        wide, y = pen.width_of(text, 15) + 34, 238 + row * 27
        pen.round(MIDDLE - wide / 2, y - 11, wide, 23, 11.5, WHITE)
        pen.dot(MIDDLE - wide / 2 + 13, y + 0.5, 4.5, _lamp(row) if _lamp(row) != WHITE else SUN)
        pen.text(text, MIDDLE - wide / 2 + 23, y, 15, INK)
    if not grown:
        _center(pen, "说一件做过的事", 252, 18, WHITE)
    _foot(pen, "按住 OK 说一件事", WHITE)


def _words(pen: Pen, page: str, screen: dict) -> None:
    ground, main = LOOKS[page]
    pen.rect(0, 0, WIDTH, HEIGHT, ground)
    title = _fit(pen, screen["title"], 16, 130)
    wide = pen.width_of(title, 16) + 26
    pen.round(24, 28, wide, 30, 15, main)
    pen.text(title, 37, 43, 16, WHITE)
    if screen["count"] > 1:
        pen.text(f"{screen['index'] + 1}/{screen['count']}", 212, 43, 15, main, align=1)
    _paragraph(pen, screen["body"], 24, 76, 192, 150, INK)
    pen.shape((0, 262), [(60, 250, 120, 262), (180, 274, 240, 260), (240, 320), (0, 320)], main)
    _foot(pen, screen["hint"], WHITE)


def _quiet(pen: Pen, words: str) -> None:
    """没有亮灯的回应，可能是「没有听清」，也可能是求助提示：不庆祝，把字写全。"""
    ground, main = LOOKS["twin"]
    pen.rect(0, 0, WIDTH, HEIGHT, ground)
    pen.round(24, 34, 44, 28, 14, main)
    for x in (36, 46, 56):
        pen.dot(x, 48, 3, WHITE)
    _paragraph(pen, words, 24, 78, 192, 210, INK)


def _lit(pen: Pen, words: str) -> None:
    """亮了一盏灯，下面是那句话。"""
    pen.rect(0, 0, WIDTH, HEIGHT, PINK)
    for radius, alpha in ((62, 0.18), (46, 0.28), (32, 0.45)):
        pen.dot(MIDDLE, 86, radius, WHITE, alpha)
    pen.dot(MIDDLE, 86, 20, SUN)
    pen.dot(MIDDLE - 6, 80, 5, WHITE, 0.85)
    for x, y, r, color in ((44, 60, 6, SUN), (198, 52, 5, WHITE), (62, 128, 4, WHITE), (186, 120, 7, SEA), (206, 92, 3, SUN)):
        pen.dot(x, y, r, color)
    _paragraph(pen, words, 24, 158, 192, 134, WHITE, center=True)


# ---- 零件 ----


def _center(pen: Pen, text: str, y, size, color: str) -> None:
    pen.text(_fit(pen, text, size, 192), MIDDLE, y, size, color, align=0.5)


def _foot(pen: Pen, hint: str, color: str) -> None:
    _center(pen, hint if hint.startswith("按住") else hint_for_keys(hint), 297, 14, color)


def _fit(pen: Pen, text: str, size, width) -> str:
    """放得下就原样，放不下就截短加省略号。"""
    text = " ".join(text.split())
    if pen.width_of(text, size) <= width:
        return text
    while text and pen.width_of(text + "…", size) > width:
        text = text[:-1]
    return text + "…"


def _paragraph(pen: Pen, text: str, x, y, width, height, color: str, center: bool = False) -> None:
    """字越少写得越大；最小一号还放不下，就截到最后一行。"""
    for size in (30, 25, 20, 17, 15):
        lines, pitch = pen.wrap(text, size, width), size * 1.36
        if len(lines) * pitch <= height:
            break
    room = int(height / pitch)
    if len(lines) > room:
        lines = [*lines[: room - 1], _fit(pen, "".join(lines[room - 1 :]), size, width)]
    top = y + (height - len(lines) * pitch) / 2 if center else y
    for row, line in enumerate(lines):
        where = (MIDDLE, 0.5) if center else (x, 0)
        pen.text(line, where[0], top + (row + 0.5) * pitch, size, color, align=where[1])


def _lamp(index: int) -> str:
    return LAMPS[index % len(LAMPS)]


# 树冠上挂灯的位置，先挂中间，再往两边
PLACES = ((0, -96), (-25, -80), (26, -82), (-11, -62), (15, -60), (-38, -60), (40, -62))


def _island(pen: Pen, x, y, grown: list[str]) -> None:
    """海、沙滩、草地和一棵树；今年每做成一件事，树上多一盏灯。"""
    pen.shape((0, y), [(60, y - 10, 120, y), (180, y + 10, 240, y - 1), (240, 320), (0, 320)], SEA)
    pen.oval(x, y + 2, 82, 15, WHITE, 0.45)
    pen.oval(x, y - 3, 70, 13, "#FFE0A3")
    pen.shape((x - 56, y - 6), [(x - 34, y - 32, x, y - 30), (x + 36, y - 30, x + 56, y - 6), (x, y + 4, x - 56, y - 6)], LEAF)
    pen.line((x, y - 24), [(x - 4, y - 44, x, y - 66)], 8, "#B8703F")
    for dx, dy, r in ((-27, -64, 25), (27, -64, 25), (0, -82, 31), (0, -62, 24)):
        pen.dot(x + dx, y + dy, r, "#2FB56C")
    pen.dot(x - 10, y - 92, 12, "#5BDC97", 0.7)
    for index in range(min(len(grown), len(PLACES))):
        dx, dy = PLACES[index]
        pen.dot(x + dx, y + dy, 9, _lamp(index), 0.35)
        pen.dot(x + dx, y + dy, 5.5, _lamp(index))


def _muted(pen: Pen) -> None:
    pen.round(MIDDLE - 30, 6, 60, 20, 10, INK)
    pen.text("已静音", MIDDLE, 16, 12, WHITE, align=0.5)
