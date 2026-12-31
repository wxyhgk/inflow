"""从 shared/quotes.json 里给一件事挑一句话。

全是本地规则：先排除不该出现的，再按关键词、图标、需求、心情加分。
同一件事每次得到同一句；没有贴切的就返回 None，不硬凑。
"""

import hashlib
import json
import re
import sqlite3
from collections.abc import Collection

from .. import clock, config
from . import items, needs, scenes

# 句子的心情。grief 只在亲人、朋友或宠物离世时用，那时也只用它：只陪着，不劝人放下。
MOODS = {
    "regret": "承认遗憾：没做成、错过了，不急着安慰",
    "longing": "想念：人、地方或从前",
    "calm": "慢下来，放过自己",
    "courage": "敢不敢迈出去、撑不撑得住",
    "joy": "高兴、好玩",
    "new_start": "还来得及，重新开始",
    "humor": "幽默、自嘲",
    "grief": "有人离世：只陪着，不劝放下",
}
KINDS = ("regret", "done", "both")
ROWS: list[dict] = json.loads((config.ROOT / "shared" / "quotes.json").read_text(encoding="utf-8"))
YEAR = [q for q in ROWS if q.get("year")]  # 今年还有好些没做时说的
PUBLIC = ("id", "text", "author", "era", "work", "origin", "translation", "source_url", "verified")

WORD, ICON, NEED, GUESSED_NEED, MOOD, KIND = 6, 4, 3, 2, 2, 1  # 各项加分
SHORTLIST = 8  # 交给 rank 的候选数

KIN = (
    "爸爸?|妈妈?|父亲|母亲|爷爷?|奶奶?|外公|外婆|姥姥|姥爷|爹|娘|老伴|丈夫|妻子|老公|老婆|哥哥?|姐姐?|弟弟?|妹妹?"
    "|叔叔?|舅舅?|姑姑?|阿姨|孩子|儿子|女儿|朋友|同学|老师|小?狗狗?|小?猫咪?|他|她|它"
)
LOSS = re.compile(
    r"去世|过世|离世|逝世|病逝|病故|最后一面|葬礼|追悼|遗物|遗照|遗像|扫墓|上坟|坟前|墓前|忌日|守灵|守孝|送终"
    r"|(?:离开|没)了(?:我们|人世|人间)"
    rf"|(?:{KIN})(?:已经|就|都|早就?)?(?:不在(?:人世|了)|没了|死了(?!心))"
)
# 可能是离世，也可能只是走开了：分不清就不说话。
UNSURE = re.compile(rf"(?:{KIN})(?:已经|就|突然|忽然|还是|先)*(?:走了(?=$|[，。！？；、,.!?;…\s以之])|离开(?:了|我))")
# 这些时候，一句漂亮话只会显得轻飘飘。
TOO_HEAVY = re.compile(
    r"癌|肿瘤|化疗|放疗|病危|重病|绝症|晚期|ICU|抢救|手术|确诊|瘫痪|截肢|植物人|流产|胎停|引产|早产"
    r"|家暴|被打|殴打|虐待|性侵|强奸|猥亵|骚扰|霸凌|抑郁|焦虑症|双相|车祸|地震|坐牢|入狱|失踪|走失|走丢|被骗|诈骗|安乐死"
    r"|(?<![养累笑烦气热冷困饿渴吓忙急])死(?![心磕记])",
    re.IGNORECASE,
)

FEELS = {
    "regret": r"错过|后悔|可惜|遗憾|失去|弄丢|搞砸|没能|来不及",
    "longing": r"想念|想起|怀念|好久|多年|从前|小时候|当年|见不到|没见|异地|老家|故乡",
    "calm": r"累|休息|安静|发呆|慢慢|放下|平静|散步|请假|睡",
    "courage": r"敢|怕|勇|第一次|挑战|坚持|辞职|上台",
    "joy": r"开心|高兴|快乐|好玩|大笑|终于|庆祝|太棒|好吃",
    "new_start": r"重新|从头|开始|再试|再来|明年|新年|新的|下次",
}
FEELS = {mood: re.compile(pattern) for mood, pattern in FEELS.items()}
KIND_MOODS = {
    "regret": {"regret", "calm", "new_start"},
    "done": {"joy"},
    "wish": {"new_start", "courage"},
}
# 事情的性质本身就说明了心情；做成的事不一定高兴，所以不替他断定
GIVEN_MOOD = {"regret": {"regret"}, "wish": {"new_start"}, "done": set()}


def _suits_kind(quote: dict, kind: str) -> bool:
    if kind == "wish":  # 还没做、也没觉得遗憾的事：不提前替他遗憾，也不提前庆祝
        return "regret" not in quote["moods"] and (
            quote["kind"] == "both" or (quote["kind"] == "done" and "courage" in quote["moods"])
        )
    return quote["kind"] in (kind, "both")


def _score(quote: dict, title: str, icon: str | None, need: str | None, guessed: set[str], moods: set[str], kind: str) -> int:
    words = [w for w in quote.get("words", ()) if w in title]
    on_topic = icon in quote["icons"]
    if quote.get("strict") and not words:  # 句子里写明了是谁、是什么，对不上就不能用
        return 0
    if quote["icons"] and not words and not on_topic:  # 说的是另一件具体的事
        return 0
    score = (WORD + max(map(len, words)) + len(words) - 1) if words else 0
    score += ICON if on_topic else 0
    if need in quote["needs"]:
        score += NEED
    elif guessed & set(quote["needs"]):
        score += GUESSED_NEED
    score += MOOD * len(moods & set(quote["moods"]))
    return score and score + (KIND if KIND_MOODS[kind] & set(quote["moods"]) else 0)


def _tie(title: str, quote_id: str) -> str:
    """同分时的固定次序：不同的事得到不同的句子，同一件事永远一样。"""
    return hashlib.sha256(f"{title}\n{quote_id}".encode()).hexdigest()


def candidates(title: str, icon: str | None, need: str | None, kind: str, seen: Collection[str] = ()) -> list[dict]:
    """合适的句子，最贴切的在前。"""
    title = title.strip()
    fresh = [q for q in ROWS if q["id"] not in seen]
    if LOSS.search(title):
        scored = [
            (1 + sum(w in title for w in q.get("words", ())), q)
            for q in fresh
            if "grief" in q["moods"] and (not q.get("strict") or any(w in title for w in q["words"]))
        ]
    elif TOO_HEAVY.search(title) or UNSURE.search(title):
        return []
    else:
        guessed = {n["need_key"] for n in needs.infer([title]) if n["evidence"]}
        moods = GIVEN_MOOD[kind] | {mood for mood, pattern in FEELS.items() if pattern.search(title)}
        scored = [
            (_score(q, title, icon, need, guessed, moods, kind), q)
            for q in fresh
            if set(q["moods"]) != {"grief"} and _suits_kind(q, kind)
        ]
    ranked = sorted(((s, q) for s, q in scored if s > 0), key=lambda pair: (-pair[0], _tie(title, pair[1]["id"])))
    return [q for _, q in ranked]


def rank(candidates: list[dict], title: str) -> int | None:
    """从候选里挑一句，返回它的下标；None 表示都不合适。

    以后可以换成本地模型来选。只收下标，模型就没有机会改写或编造句子。
    换成模型时要自己保证同一件事结果不变。
    """
    return 0


def pick(title: str, icon: str | None, need: str | None, kind: str, seen: Collection[str] = ()) -> dict | None:
    """kind：regret 遗憾，done 做成的事，wish 还没做、也谈不上遗憾的事。"""
    if needs.needs_support(title):
        return None
    shortlist = candidates(title, icon, need, kind, seen)[:SHORTLIST]
    if not shortlist:
        return None
    chosen = rank(shortlist, title)
    if not isinstance(chosen, int) or not 0 <= chosen < len(shortlist):
        return None
    return shortlist[chosen]


def for_item(conn: sqlite3.Connection, user_id: int, item_id: int, seen: Collection[str] = ()) -> dict | None:
    item = items.get_item(conn, user_id, item_id)
    flagged = conn.execute(
        "SELECT 1 FROM explorations WHERE item_id = ? AND support_flag = 1", (item_id,)
    ).fetchone()
    # 备注里写着重话时，标题再轻松也不给句子
    if flagged or needs.needs_support(item["note"]) or LOSS.search(item["note"]) or TOO_HEAVY.search(item["note"]):
        return None
    need = (item["exploration"] or {}).get("need")
    kind = "done" if item["status"] == "done" else "regret" if item["regret_level"] else "wish"
    quote = pick(item["title"], item["scene"]["icon"], need and need["key"], kind, seen)
    return quote and {key: quote[key] for key in PUBLIC if key in quote}


MANY = 3  # 还有这么多件没做，才说一句
SHORT = 32  # 放在首页，只用短的


def for_year(conn: sqlite3.Connection, user_id: int) -> dict | None:
    """还有好些事没做：一句打气的话，同一个人同一天总是同一句。"""
    left = items.list_items(conn, user_id, status="open")
    if len(left) < MANY:
        return None
    # 清单里有亲人离世、重病这样的事时，不喊加油
    if any(needs.needs_support(t) or LOSS.search(t) or TOO_HEAVY.search(t) for i in left for t in (i["title"], i["note"])):
        return None
    short = [q for q in YEAR if len(q["text"]) <= SHORT]
    quote = min(short, key=lambda q: _tie(f"{user_id} {clock.today()}", q["id"]))
    return {key: quote[key] for key in PUBLIC if key in quote}
