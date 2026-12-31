"""五子棋：棋盘横跨所有屏，轮流下，先连成五个的赢。

棋盘是大家一起摸的，点在谁的屏上都行，所以棋子算轮到的那一位的，不看是哪块屏点的。
格子只有编号，在哪块屏上由画面自己算。纯函数，不碰数据库。
"""

LINE = 5
MOST_STONES = 600
WAYS = ((1, 0), (0, 1), (1, 1), (1, -1))


def new(sides: list[dict], rounds: int = 0) -> dict:
    """sides：[{id, tint, thing}]，每人一方；rounds 让每一局换个人先下。"""
    if len(sides) == 1:  # 只有一块屏：两个人轮流用它
        sides = [*sides, {"id": None, "tint": (sides[0]["tint"] + 1) % 8, "thing": "sprout"}]
    turn = rounds % len(sides) if sides else 0
    return {"sides": sides[turn:] + sides[:turn], "stones": [], "won": None, "rounds": rounds}


def _line(taken: dict[tuple[int, int], int], cell: tuple[int, int]) -> list[tuple[int, int]] | None:
    for right, down in WAYS:
        found = [cell]
        for way in (1, -1):
            c, r = cell[0] + right * way, cell[1] + down * way
            while taken.get((c, r)) == taken[cell]:
                found.append((c, r))
                c, r = c + right * way, r + down * way
        if len(found) >= LINE:
            return sorted(found)
    return None


def place(game: dict, c: int, r: int, n: int, at: int) -> dict:
    """第 n 手下在 (c, r)。两个人同时点、点在有子的地方、已经分出胜负，都当没点。"""
    stones = game["stones"]
    if game["won"] or n != len(stones) or n >= MOST_STONES or any((s["c"], s["r"]) == (c, r) for s in stones):
        return game
    stones = [*stones, {"c": c, "r": r, "at": at}]
    taken = {(s["c"], s["r"]): i % len(game["sides"]) for i, s in enumerate(stones)}
    line = _line(taken, (c, r))
    won = {"side": taken[(c, r)], "cells": [list(cell) for cell in line], "at": at} if line else None
    return {**game, "stones": stones, "won": won}


def undo(game: dict) -> dict:
    return {**game, "stones": game["stones"][:-1], "won": None}
