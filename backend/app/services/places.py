"""从「那块屏在我右边多少毫米」推出从左到右的顺序。不关心是谁、用什么感应出来的。"""

Link = tuple[float, float | None]  # b 相对 a：往右多少、下沿高多少（不知道就是 None）


def _groups(order: list[str], links: dict[tuple[str, str], Link], axis: int) -> list[dict[str, float]]:
    """把连得起来的屏归成一组，算出每块离组里第一块多远。越晚感应到的越优先。"""
    near: dict[str, list[tuple[str, float]]] = {name: [] for name in order}
    for (a, b), link in reversed(links.items()):
        if a in near and b in near and link[axis] is not None:
            near[a].append((b, link[axis]))
            near[b].append((a, -link[axis]))
    groups, placed = [], set()
    for start in order:
        if start in placed or not near[start]:
            continue
        at, queue = {start: 0.0}, [start]
        for a in queue:
            for b, far in near[a]:
                if b not in at:
                    at[b] = at[a] + far
                    queue.append(b)
        placed |= at.keys()
        groups.append(at)
    return groups


def solve(order: list[str], lifts: dict[str, float], links: dict[tuple[str, str], Link]) -> tuple[list[str], dict[str, float]]:
    """没感应到的屏留在原位，感应到的只在它们自己占的位置里换。高低以组里最低的那块为准。"""
    arranged, raised = list(order), dict(lifts)
    for at in _groups(order, links, 0):
        seats = [i for i, name in enumerate(order) if name in at]
        for seat, name in zip(seats, sorted((order[i] for i in seats), key=at.get)):
            arranged[seat] = name
    for at in _groups(order, links, 1):
        base = min(lifts[name] for name in at) - min(at.values())
        raised.update({name: base + far for name, far in at.items()})
    return arranged, raised


# ---------- 平面上的位置 ----------
# 每块屏占一格：往右 col、往下 row。格子只说谁挨着谁，多少毫米由网页按屏的大小算。

Cell = tuple[int, int]
SIDES: dict[str, Cell] = {"left": (-1, 0), "right": (1, 0), "up": (0, -1), "down": (0, 1)}


def _touching(cells: dict[str, Cell], start: str) -> set[str]:
    at = {cell: name for name, cell in cells.items()}
    found, queue = {start}, [start]
    for name in queue:
        col, row = cells[name]
        for right, down in SIDES.values():
            beside = at.get((col + right, row + down))
            if beside and beside not in found:
                found.add(beside)
                queue.append(beside)
    return found


def close(cells: dict[str, Cell]) -> dict[str, Cell]:
    """拿走一块以后，把散开的几群挪到一起，挪得越少越好。左上角归到 (0, 0)。"""
    cells = dict(cells)
    while cells:
        group = _touching(cells, next(iter(cells)))
        rest = {name: cell for name, cell in cells.items() if name not in group}
        if not rest:
            break
        taken = {cells[name] for name in group}
        edge = {(c + x, r + y) for c, r in taken for x, y in SIDES.values()} - taken
        moves = {(ec - c, er - r) for ec, er in edge for c, r in rest.values()}
        # 剩下的一起平移，保住它们之间的样子
        right, down = min(
            (m for m in moves if not taken & {(c + m[0], r + m[1]) for c, r in rest.values()}),
            key=lambda m: (abs(m[0]) + abs(m[1]), m),
        )
        cells.update({name: (c + right, r + down) for name, (c, r) in rest.items()})
    left, top = (min((cell[axis] for cell in cells.values()), default=0) for axis in (0, 1))
    return {name: (c - left, r - top) for name, (c, r) in cells.items()}


def push(cells: dict[str, Cell], spot: Cell, side: str) -> dict[str, Cell]:
    """把 spot 那一格空出来：挨着的一串都往 side 推一格。"""
    right, down = SIDES[side]
    at, cells = {cell: name for name, cell in cells.items()}, dict(cells)
    col, row = spot
    while (name := at.get((col, row))) is not None:
        col, row = col + right, row + down
        cells[name] = (col, row)
    return cells


def beside(cells: dict[str, Cell], name: str, to: str, side: str) -> dict[str, Cell]:
    """把 name 放到 to 的旁边。那里有人就往外推一格，正好插进去。"""
    others = {other: cell for other, cell in cells.items() if other != name}
    spot = (cells[to][0] + SIDES[side][0], cells[to][1] + SIDES[side][1])
    return {**push(others, spot, side), name: spot}


def trail(cells: dict[str, Cell]) -> list[str]:
    """一笔走过每块屏的次序：从左上开始，先往右、再往下。走不成一笔就一行一行来。"""
    at = {cell: name for name, cell in cells.items()}
    reading = sorted(at, key=lambda cell: (cell[1], cell[0]))

    def walk(path: list[Cell]) -> list[Cell] | None:
        if len(path) == len(at):
            return path
        col, row = path[-1]
        for side in ("right", "down", "left", "up"):
            step = (col + SIDES[side][0], row + SIDES[side][1])
            if step in at and step not in path and (found := walk([*path, step])):
                return found
        return None

    path = next((found for start in reading if (found := walk([start]))), reading)
    return [at[cell] for cell in path]
