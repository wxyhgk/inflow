"""聊天记录：认出谁说了什么。只按常见的复制和导出格式认，认不出名字的就算不知道是谁。"""

import re

MOST = 20_000  # 一次最多多少字
_DAY = r"(?:\d{4}[-/年.]\d{1,2}[-/月.]\d{1,2}日?|\d{1,2}[-/月]\d{1,2}日?|昨天|今天|星期.|周.)"
_TIME = r"(?:(?:上午|下午|晚上|凌晨|中午)?\s*\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp][Mm])?)"
_WHEN = rf"(?:{_DAY}\s*{_TIME}|{_TIME}|{_DAY})"
_NAME = r"[^\s:：,，。！？!?\d/][^:：,，。！？!?\n]{0,23}?"
# 名字自己占一行：「小王 2026/12/30 10:11」「2026-12-30 10:11:12 小王(12345)」「小王:」
HEADS = [
    re.compile(rf"(?P<name>{_NAME})\s*[:：]?\s+{_WHEN}"),
    re.compile(rf"{_WHEN}\s+(?P<name>{_NAME})\s*[:：]?"),
    re.compile(rf"(?P<name>{_NAME})\s*[:：]"),
]
# 名字和话在同一行：「小王：跑完了」，前面可以有时间
SAID = re.compile(rf"(?:[\[【(（]?{_WHEN}[\]】)）]?\s*)?(?P<name>{_NAME})\s*[:：](?!//)\s*(?P<text>.+)")
_ACCOUNT = re.compile(r"\s*(?:\(\d{5,}\)|<[^<>]+>)$")  # QQ 导出时名字后面的号码或邮箱
_STAMP = re.compile(rf"{_WHEN}|\[[^\[\]]{{1,6}}\]")  # 单独一行的时间、「[图片]」


def _head(line: str) -> str | None:
    for head in HEADS:
        if found := head.fullmatch(line):
            return found["name"]
    return None


def parse(text: str) -> list[tuple[str | None, str]]:
    """[(谁, 一句话)]，谁为 None 表示认不出。"""
    lines = [line for raw in text.splitlines() if (line := raw.strip("\ufeff\u200b \t\u3000"))]
    # 有两行以上的名字单独成行，就只认这一种：不然「地点：操场」会被当成一个人
    apart = sum(_head(line) is not None for line in lines) >= 2
    inline = not apart and sum(SAID.fullmatch(line) is not None for line in lines) >= 2
    who, said = None, []
    for line in lines:
        if apart and (name := _head(line)):
            who = _ACCOUNT.sub("", name).strip()
        elif inline and (found := SAID.fullmatch(line)):
            who = _ACCOUNT.sub("", found["name"]).strip()
            said.append((who, found["text"].strip()))
        elif not _STAMP.fullmatch(line):
            said.append((who, line))
    return said


def names(said: list[tuple[str | None, str]]) -> list[str]:
    """说过话的人，说得多的在前。"""
    count: dict[str, int] = {}
    for who, _ in said:
        if who:
            count[who] = count.get(who, 0) + 1
    return sorted(count, key=lambda who: -count[who])


def looks_like(text: str) -> bool:
    """粘贴来的一段是不是聊天记录：至少三行，或者认得出两句是谁说的。"""
    return sum(bool(line.strip()) for line in text.splitlines()) >= 3 or bool(names(parse(text)))
