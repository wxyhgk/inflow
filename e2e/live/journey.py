"""不用浏览器，走一遍完整主线，并检查各处拒绝规则。用临时数据库，不碰演示数据。"""

import httpx
from service import running, workspace


def call(method, path, expect=200, **body):
    r = http.request(method, path, json=body or None)
    assert r.status_code == expect, f"{method} {path}: {r.status_code} {r.text}"
    return r.json() if r.content else None


def step(text):
    print("✓", text)


with workspace() as env, running(env) as base, httpx.Client(base_url=base + "/api", timeout=10, trust_env=False) as http:
    regret = call("GET", "/items/regrets")["items"][0]
    step(f"今年最惦记的事：{regret['title']}")

    exp = call("POST", "/explorations", 201, item_id=regret["id"])
    eid = exp["id"]
    call("POST", f"/explorations/{eid}/answers", answer="爸爸在旁边，我们都没说话，但很安心")

    # 第二题在设备上回答：先确认遮挡时不泄露，再抬起
    state = call("GET", "/device")
    assert state["shielded"] and regret["title"] not in str(state)
    call("POST", "/device/events", kind="raise")
    while call("GET", "/device")["page"] != "explore":
        call("POST", "/device/events", kind="swipe_left")
    call("POST", "/device/events", kind="voice", text="总说忙，一拖再拖")
    call("POST", "/device/events", kind="lower")
    step("第二题由模拟设备回答")

    exp = call("POST", f"/explorations/{eid}/answers", answer="怕以后没有机会再和他一起待着")
    assert exp["step"] == 4 and exp["candidates"][0]["need_key"] == "companionship"
    secret = "这是只写给自己的一句话"
    call("POST", f"/explorations/{eid}/confirm", need_key="companionship", statement=secret)
    step("本人确认需求：陪伴")

    assert call("GET", f"/matches?exploration_id={eid}")["matches"] == []
    call("PUT", "/matches/profile", exploration_id=eid, share_note="想找人一起早起爬一次山", active=True)
    found = call("GET", f"/matches?exploration_id={eid}")
    assert [m["user"]["id"] for m in found["matches"]] == [2, 3], found
    assert secret not in str(found)
    step("开启后匹配到：" + "、".join(m["user"]["display_name"] for m in found["matches"]))

    both = {"activity_key": "sunrise_hike", "need_key": "companionship", "message": "一起去吗？"}
    call("POST", "/connections", 409, target_user_id=4, **both)
    conn = call("POST", "/connections", 201, target_user_id=2, **both)
    cid = conn["id"]
    call("POST", f"/connections/{cid}/messages", 409, body="还没同意就发消息")
    call("POST", "/twins/2/messages", 403, body="还没连接就找数字人")
    call("POST", f"/connections/{cid}/simulate-response", accept=True)
    sent = call("POST", f"/connections/{cid}/messages", 201, body="你一般几点出发？")
    assert sent["simulated_reply"]["simulated"]
    step("（模拟）对方接受，可以对话")

    deep = call("POST", f"/connections/{cid}/deep-link", 201)
    deep = call("POST", f"/deep-links/{deep['id']}/simulate-response", accept=True)
    assert deep["layers"][0]["their_answer"] is None
    for n in range(3):
        deep = call("POST", f"/deep-links/{deep['id']}/answers", answer=f"第{n + 1}层，我的回答")
        assert deep["layers"][n]["their_answer"]
    deep = call("PUT", f"/deep-links/{deep['id']}/first-step", text="周六先一起走一段近的山路")
    step("深度链接三层完成，第一步：" + deep["first_step"])

    said = call("POST", "/twins/2/messages", 201, body="你是真人吗？")
    assert said["reply"]["simulated"] and "模拟" in said["reply"]["body"]
    step("数字人表明身份：" + said["reply"]["body"])

    me = call("GET", "/me")["id"]
    call("POST", f"/twins/{me}/messages", 403, body="还没授权")
    call("PUT", "/twins/me/consent", acknowledged=True, audience="self", allowed_topics=["companionship"],
         samples=["今天有点累呀，不过还好呀。"])
    call("POST", f"/twins/{me}/messages", 201, body="我还是想和爸爸去看日出")
    gone = call("DELETE", "/twins/me/consent")
    assert gone["status"] == "revoked" and gone["tone_summary"] == []
    call("POST", f"/twins/{me}/messages", 403, body="撤回之后")
    step("自己的数字人：授权、对话、撤回后立即失效")

    call("POST", f"/connections/{cid}/close")
    call("POST", "/twins/2/messages", 403, body="连接关闭之后")
    step("关闭连接后，对方的数字人也不再可聊")
