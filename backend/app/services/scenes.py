"""一句话 → 一幕景象的数据。

read_scene() 是快的一层：本地关键词，当场就有。of_item() 是唯一出口：后台读得更准时用后台的
（见 insight.py），两层返回的形状相同。认不出的项一律是 None，不猜。
"""

import json
import sqlite3

from .. import config

CATALOG = json.loads((config.ROOT / "shared" / "scenes.json").read_text(encoding="utf-8"))
FALLBACK = "sprout"

# 供画面组合使用；同一项里越靠前越优先
CLUES: dict[str, dict[str, tuple[str, ...]]] = {
    "time": {
        "dawn": ("日出", "清晨", "凌晨", "天亮", "一早"),
        "dusk": ("日落", "黄昏", "傍晚", "夕阳", "晚霞"),
        "night": ("晚上", "半夜", "夜里", "深夜", "星空", "星星", "跨年"),
        "day": ("中午", "下午", "上午", "白天"),
    },
    "weather": {
        "rain": ("下雨", "大雨", "暴雨", "淋雨"),
        "snow": ("下雪", "大雪", "初雪", "雪场", "滑雪"),
        "wind": ("大风", "台风"),
        "sun": ("晴天", "太阳", "阳光"),
    },
    "people": {
        "alone": ("一个人", "独自", "自己去"),
        "group": ("全家", "大家", "同学们", "朋友们", "聚会", "一群"),
        "two": ("和", "跟", "陪", "一起"),
    },
    "mood": {
        "calm": ("安心", "平静", "慢慢", "安静", "发呆"),
        "proud": ("终于", "第一次", "完成", "学会", "考过", "跑完"),
        "tender": ("想念", "外婆", "奶奶", "爸爸", "妈妈", "告别", "眼泪"),
        "joy": ("开心", "好玩", "大笑", "太棒", "快乐"),
    },
}


def _icon(text: str) -> str:
    """命中的词越长越准；一样长时取目录里靠前的。与前端 icons/match.js 同一规则。"""
    best, length = FALLBACK, 0
    for icon in CATALOG:
        for word in icon["words"]:
            if len(word) > length and word in text:
                best, length = icon["key"], len(word)
    return best


def _clue(text: str, options: dict[str, tuple[str, ...]]) -> str | None:
    return next((key for key, words in options.items() if any(w in text for w in words)), None)


def read_scene(title: str) -> dict:
    return {
        "icon": _icon(title),
        **{name: _clue(title, options) for name, options in CLUES.items()},
        "source": "keywords",
    }


def of_item(conn: sqlite3.Connection, item_id: int, title: str) -> dict:
    found = conn.execute(
        "SELECT scene_json FROM scene_readings WHERE item_id = ? AND title = ?", (item_id, title)
    ).fetchone()
    return {**json.loads(found["scene_json"]), "source": "haiku"} if found else read_scene(title)
