"""模拟数字人：用授权时提取的语气特征，套本地模板回复。没有 AI，也不代表本人。

语气样本只在 extract_tone 里过一遍，存下来的只有下面固定词表里的短语。
"""

import json
import re
import sqlite3

from .. import db
from ..catalog import NEEDS
from ..errors import api_error, not_found
from . import explorations, needs, pairs

LABEL = "模拟数字人 · 非本人"

# ---- 语气 ----

# 只收放在任何话题前后都不突兀的短语：「哈哈」之类不收，免得接在难过的话后面。
# 长的在前，「嗯嗯」不会被认成「嗯」。
OPENERS = ("怎么说呢", "我想了想", "说实话", "说真的", "坦白说", "话说", "其实", "哎呀", "嗯嗯", "嗯", "哎")
CLOSERS = ("一步一步来", "慢慢来", "慢慢说", "不着急", "没关系", "都可以", "都行", "不急")
PARTICLES = ("呀", "啊", "呢", "吧", "嘛", "啦", "哦", "呗")
MARKS = {"～": "[～~]", "……": "…|\\.{3}", "！": "[！!]"}
MARK_NAMES = {"～": "波浪号", "……": "省略号", "！": "感叹号"}
SHORT_SENTENCE = 12

SENTENCE_BREAK = re.compile(r"[。！？!?；;…～~\n]+|\.{3,}")
CLAUSE_BREAK = re.compile(r"[，,、：:\s]+")


def extract_tone(samples: list[str]) -> dict:
    sentences = [s.strip() for text in samples for s in SENTENCE_BREAK.split(text) if s.strip()]
    clauses = [c for s in sentences for c in CLAUSE_BREAK.split(s) if c]
    # 整条样本或整句恰好就是词表短语时不记，否则等于存下了原话。
    whole = {*sentences, *(CLAUSE_BREAK.sub("", s) for s in sentences)}

    def common(found: list[str | None]) -> list[str]:
        kept = [f for f in found if f and f not in whole]
        return sorted(dict.fromkeys(kept), key=kept.count, reverse=True)[:2]

    openers = common([next((o for o in OPENERS if s.startswith(o)), None) for s in sentences])
    closers = common([next((x for x in CLOSERS if s.endswith(x)), None) for s in sentences])
    particles = common([next((p for p in PARTICLES if c.endswith(p)), None) for c in clauses])
    marks = [m for m, rule in MARKS.items() if 2 * sum(bool(re.search(rule, t)) for t in samples) >= len(samples)][:1]
    average = sum(map(len, sentences)) / max(len(sentences), 1)
    sentence = "short" if average <= SHORT_SENTENCE else "long"

    quoted = lambda words: "".join(f"「{w}」" for w in words)  # noqa: E731
    summary = ["句子短" if sentence == "short" else "句子偏长，喜欢把话说完整"]
    if openers:
        summary.append(f"常用{quoted(openers)}开头")
    if particles:
        summary.append(f"常用{quoted(particles)}结尾")
    if closers:
        summary.append(f"爱说{quoted(closers)}")
    if marks:
        summary.append(f"爱用{MARK_NAMES[marks[0]]}")
    return {
        "openers": [f"{o}，" for o in openers],
        "particles": particles,
        "closers": [f"{c}。" for c in closers],
        "marks": marks,
        "sentence": sentence,
        "summary": summary,
    }


# ---- 同意 ----


def get_consent(conn: sqlite3.Connection, user_id: int) -> dict:
    r = conn.execute("SELECT * FROM persona_consents WHERE user_id = ?", (user_id,)).fetchone()
    if r is None:
        return {
            "status": "none", "audience": None, "allowed_topics": [], "tone_summary": [],
            "granted_at": None, "revoked_at": None,
        }
    return {
        "status": r["status"],
        "audience": r["audience"],
        "allowed_topics": json.loads(r["allowed_topics_json"]),
        "tone_summary": json.loads(r["tone_json"]).get("summary", []),
        "granted_at": r["granted_at"],
        "revoked_at": r["revoked_at"],
    }


def grant(
    conn: sqlite3.Connection, user_id: int, audience: str, allowed_topics: list[str], samples: list[str]
) -> dict:
    conn.execute(
        """INSERT INTO persona_consents
             (user_id, status, audience, allowed_topics_json, tone_json, granted_at, revoked_at)
           VALUES (?, 'granted', ?, ?, ?, ?, NULL)
           ON CONFLICT (user_id) DO UPDATE SET
             status = 'granted', audience = excluded.audience,
             allowed_topics_json = excluded.allowed_topics_json, tone_json = excluded.tone_json,
             granted_at = excluded.granted_at, revoked_at = NULL""",
        (
            user_id, audience, json.dumps(list(dict.fromkeys(allowed_topics))),
            json.dumps(extract_tone(samples), ensure_ascii=False), db.now(),
        ),
    )
    return get_consent(conn, user_id)


def revoke(conn: sqlite3.Connection, user_id: int) -> dict:
    conn.execute(
        """UPDATE persona_consents SET status = 'revoked', tone_json = '{}', revoked_at = ?
           WHERE user_id = ? AND status = 'granted'""",
        (db.now(), user_id),
    )
    return get_consent(conn, user_id)


def _access(conn: sqlite3.Connection, viewer_id: int, owner_id: int) -> tuple[bool, str]:
    """现在能不能聊，以及给使用者看的原因。每次读写消息都重新判断。"""
    status, audience = "none", None
    r = conn.execute("SELECT status, audience FROM persona_consents WHERE user_id = ?", (owner_id,)).fetchone()
    if r:
        status, audience = r["status"], r["audience"]
    if viewer_id == owner_id:
        if status == "granted":
            return True, "你已同意使用自己的语气，可以随时撤回。"
        if status == "revoked":
            return False, "你已撤回同意，语气特征已清除。想继续聊，需要重新同意并提供几句话。"
        return False, "你还没有同意生成自己的数字人。"
    if not pairs.are_connected(conn, viewer_id, owner_id):
        return False, "你们现在没有连接，不能和 TA 的数字人聊。"
    if status == "granted" and audience == "connections":
        return True, "本人同意让已连接的人和模拟数字人聊。"
    if status == "revoked":
        return False, "本人已撤回同意，数字人停用了。"
    return False, "本人没有开放数字人。"


def _require_access(conn: sqlite3.Connection, viewer_id: int, owner_id: int) -> None:
    allowed, reason = _access(conn, viewer_id, owner_id)
    if not allowed:
        raise api_error(403, "consent_required", reason)


def _owner(conn: sqlite3.Connection, owner_id: int) -> dict:
    found = conn.execute(
        "SELECT id, display_name, city, bio, avatar_hue FROM users WHERE id = ?", (owner_id,)
    ).fetchone()
    if found is None:
        raise not_found("数字人")
    return dict(found)


def list_twins(conn: sqlite3.Connection, viewer_id: int) -> list[dict]:
    connected = conn.execute(
        """SELECT CASE WHEN requester_id = :me THEN target_id ELSE requester_id END AS id
           FROM connections WHERE status = 'accepted' AND :me IN (requester_id, target_id)
           ORDER BY updated_at DESC, connections.id DESC""",
        {"me": viewer_id},
    )
    twins = []
    for owner_id in [viewer_id, *(r["id"] for r in connected)]:
        can_chat, reason = _access(conn, viewer_id, owner_id)
        consent = get_consent(conn, owner_id)
        if owner_id != viewer_id and not can_chat:
            # 对方没有向你开放时，只告诉你状态，不透露 TA 选过的话题和语气。
            consent |= {"audience": None, "allowed_topics": [], "tone_summary": [], "granted_at": None, "revoked_at": None}
        twins.append({
            "owner": _owner(conn, owner_id), "is_self": owner_id == viewer_id,
            "consent": consent, "can_chat": can_chat, "reason": reason,
        })
    return twins


# ---- 回复 ----

SUPPORT_REPLY = (
    "先停一下角色对话。这里只是本机上的模拟，没有人在另一端，也处理不了紧急情况。"
    "如果你有伤害自己的念头，请现在就联系一个你信任的人，告诉 TA 你的情况，请 TA 陪着你。"
    "在中国大陆，可以拨打 12356 心理援助热线；如果有紧急危险，请立即拨打 120 或 110。"
)

IDENTITY = re.compile(
    r"真人|本人|机器人|人工智能|数字人|模拟|(?<![a-z])ai(?![a-z])|你(?:到底|究竟)?是谁|是不是你|是你吗|真的是你|你是真的",
    re.IGNORECASE,
)
# 「没给爸爸打电话」「我答应过他」「这代表我不勇敢」是在讲自己的事，所以都要求带上请求的说法。
CONTACT = "(?:电话|手机号|号码|微信|联系方式|地址|住址|定位|银行卡|密码)"
DELEGATE = re.compile(
    r"(?:替|代)(?!代|表).{1,4}(?:答应|同意|决定|承诺|保证|回复|约|做主)|(?:能|可以|你)代表"
    r"|你.{0,5}(?:答应|保证|承诺)|(?<![不没])能(?:不能)?(?:保证|承诺)|能答应[吗么我]|答应我.{0,6}(?:[吗吧？?]|好不好)"
    r"|帮我约|约(?:个|一下|定)?(?:时间|见面|饭|咖啡)|约你|见个面"
    r"|转账|汇款|打钱|帮我付款|(?:发|给我).{0,3}红包|借我|借点钱|转我"
    rf"|(?:给我|留个|留一下|要|加你|加个|发我|告诉我).{{0,4}}{CONTACT}|{CONTACT}.{{0,3}}(?:给我|发我|告诉我|多少)"
)
# 只用于别人的数字人：对自己说「周末一起去吗」是在想事情，对别人说就是邀约。
INVITE = re.compile(
    r"(?:什么时候|几点|哪天|周[一二三四五六日末天]|明天|后天|今晚|下周|明年|我们|咱们).{0,12}"
    r"(?:见|约|有空|碰面|一起|方便|出发).*(?:吗|吧|[？?]|好不好|行不行)|有空吗"
)
QUESTION = re.compile(r"[？?吗]|什么|哪|怎么|多少|几|是不是|有没有|会不会|喜不喜欢|为什么|[说讲聊]{2}|告诉我")
GREETING = re.compile(r"(?:你好|您好|嗨|哈喽|hello|hi|在吗|早安|早上好|晚上好)[呀啊]?", re.IGNORECASE)
QUOTE_LIMIT = 18

# {who}：自己的数字人说「我」，别人的数字人问「你」。
QUESTIONS: dict[str, list[str]] = {
    "companionship": ["{who}最希望那时坐在旁边的人是谁", "上一次觉得有人陪着，{who}们在做什么", "不说话也自在的时刻，{who}先想到哪一次"],
    "being_seen": ["{who}最希望谁留意到，是哪一件小事", "当时{who}最想听到的一句话是什么", "有人留意到的时候，{who}心里是什么感觉"],
    "freedom": ["只按自己的节奏来，{who}会先做什么", "现在{who}最想放下的一件「应该」是什么", "最自在的时候，{who}人在哪里"],
    "courage": ["迈出第一步，{who}最怕的是什么", "上一次害怕但还是去做了，是哪件事", "把第一步缩到很小，{who}会从哪里开始"],
    "belonging": ["不用解释自己的地方，{who}先想到哪里", "和谁在一起时，{who}最像自己", "让{who}觉得「回来了」的，是什么样的小事"],
    "expression": ["如果只写第一句，{who}会写什么", "一直没说出口的那句话，{who}最想说给谁", "说出来以后，{who}希望发生什么"],
    "growth": ["和一年前比，{who}多会了哪一点", "接下来{who}最想弄懂的一小块是什么", "学的时候，{who}最享受哪一段"],
    "peace": ["关于那段过去，{who}现在最想留下什么", "如果能补一句话，{who}会说什么", "要好好告一段落，{who}觉得还差哪一步"],
}
OPEN_QUESTIONS = ["这件事里，{who}最在意的是哪一部分", "想到这里，{who}心里先冒出来的是什么", "如果只留下一个画面，{who}会留下哪一个"]


def _names(keys: list[str]) -> str:
    return "".join(f"「{NEEDS[k]['label']}」" for k in keys)


def _topics(text: str) -> list[dict]:
    return [c for c in needs.infer([text]) if c["evidence"]]


def _quote(text: str) -> str | None:
    first = next((s.strip() for s in SENTENCE_BREAK.split(text) if s.strip()), "")
    return first if 0 < len(first) <= QUOTE_LIMIT and not GREETING.fullmatch(first) else None


def _in_tone(tone: dict, turn: int, who: str, said: str, question: str, detail: str = "") -> str:
    """把「接住的话」和「小问题」按语气特征拼起来。said 的结尾要能接任何一个语气词。"""

    def pick(name: str) -> str:
        words = tone.get(name, [])
        # 只有一种说法时隔一轮用一次，免得句句都一样。
        words = words + [""] if len(words) < 2 else words
        return words[turn % len(words)]

    particles = tone.get("particles") or [""]
    said += particles[turn % len(particles)]
    end = (tone.get("marks") or ["。"])[0]
    if tone.get("sentence") == "long":
        whom = "自己" if who == "我" else "你"
        lead = [f"不用急着有答案，只是想问问{whom}，", f"想到这里，也想问问{whom}，"][turn % 2]
        return f"{pick('openers')}{said}{detail}{end}{lead}{question}？{pick('closers')}"
    return f"{pick('openers')}{said}{end}{question}？{pick('closers')}"


def _reply(conn: sqlite3.Connection, viewer_id: int, owner: dict, body: str) -> str:
    if needs.needs_support(body):
        return SUPPORT_REPLY

    history = conn.execute(
        "SELECT role, body FROM twin_messages WHERE viewer_id = ? AND owner_id = ? ORDER BY id DESC",
        (viewer_id, owner["id"]),
    ).fetchall()
    # 每种回复都至少有两种说法，按轮次轮换，所以不会和上一条一样。
    turn = sum(m["role"] == "twin" for m in history)
    is_self = owner["id"] == viewer_id
    who, name = ("我", "") if is_self else ("你", owner["display_name"])

    invited = not is_self and INVITE.search(body)
    if DELEGATE.search(body) or invited:
        if is_self:
            return [
                "我只是模拟，不能代表本人答应、约时间、转账或给出联系方式。这些要由你自己来决定和去做。",
                "这件事模拟数字人做不了，也不能替你答应。要不要做、怎么做，由你自己决定。",
            ][turn % 2]
        return [
            f"我是模拟数字人，不能代表{name}答应、约时间、转账或给出联系方式。请直接在连接里问本人。",
            f"这件事只有{name}本人能回答。我只是模拟，说了不算，请直接在连接里问本人。",
        ][turn % 2]
    if IDENTITY.search(body):
        if is_self:
            return [
                "我是模拟数字人，不是真人，也不是你本人。回复由本机模板按你同意的语气拼出来，只是陪你把话想一想。",
                "不是真人。我是按你同意的语气拼出来的模拟，不能代表你本人。",
            ][turn % 2]
        return [
            f"我是模拟数字人，不是{name}本人，也不能代表 TA。想和本人说话，请直接在连接里问本人。",
            f"不是本人。我只是按{name}同意的语气拼出来的模拟，想确认什么，请直接在连接里问本人。",
        ][turn % 2]

    r = conn.execute(
        "SELECT allowed_topics_json, tone_json FROM persona_consents WHERE user_id = ?", (owner["id"],)
    ).fetchone()
    allowed, tone = json.loads(r["allowed_topics_json"]), json.loads(r["tone_json"])

    mentioned = _topics(body)
    topic = next((c for c in mentioned if c["need_key"] in allowed), None)
    if mentioned and topic is None:
        label = _names([mentioned[0]["need_key"]])
        whose = "你" if is_self else "本人"
        return [
            f"{whose}没有授权我谈{label}，这个我先不往下说。可以聊的有{_names(allowed)}，{who}想从哪个说起？",
            f"{label}不在{whose}授权的话题里，我就停在这里。{_names(allowed)}里，{who}现在更想聊哪个？",
        ][turn % 2]

    # 回答上一个小问题时往往不会再提到话题，所以接着最近聊过的话题。
    key = topic["need_key"] if topic else next(
        (c["need_key"] for m in history if m["role"] == "user" for c in _topics(m["body"]) if c["need_key"] in allowed),
        None,
    )

    if not is_self and re.search(f"你(?!好|知道吗)|{re.escape(name)}", body) and QUESTION.search(body):
        question = f"说回你：{QUESTIONS[key][turn % 3].format(who='你')}？" if key else (
            f"我能陪你聊的是{_names(allowed)}，你想从哪个说起？"
        )
        return [
            f"{name}自己的经历和想法，我不知道，也不会编，请直接在连接里问本人。{question}",
            f"这要{name}本人来说，我只是模拟，不会替 TA 编一个答案。{question}",
        ][turn % 2]

    if topic:
        evidence = topic["evidence"][0]
        quote = evidence if len(evidence) <= QUOTE_LIMIT else None
    else:
        quote = _quote(body)
    said = f"{who}说「{quote}」，" if quote else ""

    if key:
        label = _names([key])
        said += (
            [f"听起来和{label}有关", f"我听到的是{label}", f"这里面好像有{label}"] if topic
            else [f"我们还在聊{label}", f"这也和刚才的{label}连着"]
        )[turn % (3 if topic else 2)]
        detail = f"，也就是{NEEDS[key]['description'].rstrip('。')}" if topic else ""
        return _in_tone(tone, turn, who, said, QUESTIONS[key][turn % 3].format(who=who), detail)

    if is_self:
        latest = explorations.latest_confirmed(conn, viewer_id)
        if latest and latest["confirmed_need"]["key"] in allowed:
            need = latest["confirmed_need"]["key"]
            said += f"可能又回到了我确认过的{_names([need])}，就是「{latest['item_title']}」那件事"
            return _in_tone(tone, turn, who, said, QUESTIONS[need][turn % 3].format(who=who))
        said += "先陪自己在这里停一下" if quote else "我在，先陪自己停一下"
        return _in_tone(tone, turn, who, said, OPEN_QUESTIONS[turn % 3].format(who=who))

    said += "先聊聊看" if quote else f"我是{name}的模拟数字人，先聊聊看"
    question = [f"我能陪你聊的是{_names(allowed)}，你想从哪个说起", f"{_names(allowed)}里，哪个离你现在想的更近"][turn % 2]
    return _in_tone(tone, turn, who, said, question)


# ---- 消息 ----


def _message(r: sqlite3.Row) -> dict:
    is_twin = r["role"] == "twin"
    return {
        "id": r["id"], "role": r["role"], "body": r["body"], "simulated": is_twin,
        "label": LABEL if is_twin else None, "created_at": r["created_at"],
    }


def list_messages(conn: sqlite3.Connection, viewer_id: int, owner_id: int) -> list[dict]:
    _owner(conn, owner_id)
    _require_access(conn, viewer_id, owner_id)
    found = conn.execute(
        "SELECT * FROM twin_messages WHERE viewer_id = ? AND owner_id = ? ORDER BY id", (viewer_id, owner_id)
    )
    return [_message(r) for r in found]


def send_message(conn: sqlite3.Connection, viewer_id: int, owner_id: int, body: str) -> dict:
    owner = _owner(conn, owner_id)
    _require_access(conn, viewer_id, owner_id)
    reply = _reply(conn, viewer_id, owner, body)

    def add(role: str, text: str) -> dict:
        return _message(conn.execute(
            "INSERT INTO twin_messages (owner_id, viewer_id, role, body, created_at) VALUES (?, ?, ?, ?, ?) RETURNING *",
            (owner_id, viewer_id, role, text, db.now()),
        ).fetchone())

    return {"message": add("user", body), "reply": add("twin", reply)}


def clear_messages(conn: sqlite3.Connection, viewer_id: int, owner_id: int) -> None:
    """清除自己的对话总是允许，不看同意状态。"""
    _owner(conn, owner_id)
    conn.execute("DELETE FROM twin_messages WHERE viewer_id = ? AND owner_id = ?", (viewer_id, owner_id))
