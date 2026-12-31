"""需求与活动的固定目录。匹配只比较这里的 key。"""

NEEDS: dict[str, dict[str, str]] = {
    "companionship": {"label": "陪伴", "description": "想和在意的人待在一起，而不只是把事情做完。"},
    "being_seen": {"label": "被看见", "description": "希望自己的努力和感受有人留意到。"},
    "freedom": {"label": "自由", "description": "想按自己的节奏走，不必先向谁交代。"},
    "courage": {"label": "勇气", "description": "想证明自己敢迈出那一步。"},
    "belonging": {"label": "归属", "description": "想有一个可以回去、不必解释自己的地方。"},
    "expression": {"label": "表达", "description": "心里有话，想用自己的方式说出来。"},
    "growth": {"label": "成长", "description": "想看到自己比从前多会一点、多懂一点。"},
    "peace": {"label": "和解", "description": "想和一段过去、一个人或自己好好告一段落。"},
}

ACTIVITIES: dict[str, str] = {
    "sunrise_hike": "去山顶看日出",
    "write_story": "写完一篇小说",
    "solo_trip": "一个人去旅行",
    "learn_instrument": "学会一件乐器",
    "first_skydive": "体验一次跳伞",
    "family_cooking": "学做一道家里的菜",
    "learn_swim": "学会游泳",
    "old_friend": "去见一位老朋友",
}

SIMULATED = [
    {"key": "hardware", "label": "StopWatch 硬件", "detail": "圆屏、触摸、抬起和电量都由网页模拟，没有连接真实设备。"},
    {"key": "voice", "label": "语音", "detail": "StopWatch 用打字或预设短句代替，没有用麦克风。首页「按住说」用真的麦克风：录音只在这台电脑上听写、不保存，听到的字会发给 Claude 挑出那件事。「说说话」能用麦克风，由这台电脑上的模型听写和回答，录音不保存；「聊聊」也用麦克风，声音会发给 OpenAI，要记的事由 Claude 挑出来。用手机时，要从现场电脑的加密入口（https）打开才有麦克风，否则只能打字。"},
    {"key": "scene", "label": "生成景象", "detail": "图是预先画好的 29 枚，不是 AI 画的。先按关键词当场挑一枚；配置了密钥时，再把原话发给 Anthropic 的 Claude Haiku 5.5 校正。"},
    {"key": "matching", "label": "匹配对象", "detail": "预置的候选人全部虚构，按固定规则比对。只有现场输入名字加入的是真人，会单独标明。"},
    {"key": "replies", "label": "对方的回应", "detail": "虚构人物的接受、拒绝和回信由演示者触发，内容是预先写好的。现场的真人只由本人回应。"},
    {"key": "twin", "label": "数字人", "detail": "由本地模板和语气特征拼出回复，没有接入 AI 模型，也不代表本人。"},
]


def need_tag(key: str) -> dict[str, str]:
    if not key:
        return None
    return {"key": key, "label": NEEDS[key]["label"]}


def activity_tag(key: str) -> dict[str, str] | None:
    if not key:  # 现场打个招呼认识的，没有共同的事
        return None
    return {"key": key, "label": ACTIVITIES[key]}
