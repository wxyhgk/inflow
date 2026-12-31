"""和本机的 AI 说说话：没有模型、排队、逐字出现、听写，说几轮后自然收尾。

/api/talk 和 /api/listen 由这里代替回答，不用真的模型，结果才每次一样。
"""

import json

from playwright.sync_api import expect

from kit import PICKED

FAKE_MIC = """
navigator.mediaDevices.getUserMedia = async () => {
  const audio = new AudioContext();
  const tone = audio.createOscillator();
  const out = audio.createMediaStreamDestination();
  tone.connect(out);
  tone.start();
  return out.stream;
};
"""


def run(kit):
    context = kit.page.context.browser.new_context(viewport=kit.page.viewport_size, locale="zh-CN")
    context.add_init_script(FAKE_MIC)
    page = context.new_page()
    page.add_init_script(PICKED)
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: kit.problems.append(f"脚本错误：{e}"))
    say, box = page.get_by_role("button", name="说", exact=True), page.get_by_label("想说的话")

    def shot(name):
        kit.count += 1
        page.wait_for_timeout(1200)
        assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), name
        page.screenshot(path=kit.out / f"{kit.count:02}-{name}.png")
        print("  ✓", name, flush=True)

    missing = {"detail": {"code": "no_chat_model", "message": "还没有接入对话模型。"}}
    page.route("**/api/talk", lambda route: route.fulfill(status=501, json=missing))
    page.goto(f"{kit.base}/#/tree")
    page.get_by_role("link", name="说说话").click()
    box.fill("我想学游泳，又怕水")
    say.click()
    expect(page.get_by_text("现在没有能说话的 AI")).to_be_visible()
    expect(box).to_have_count(0)
    shot("说说话-没有模型")

    asked, busy = [], [True]

    def answer(route):
        if busy:
            busy.clear()
            detail = {"code": "busy", "message": "现在用的人有点多，大约 8 秒后再试。"}
            return route.fulfill(status=503, json={"detail": detail})
        asked.append(route.request.post_data_json)
        words = ["怕水，", "也想学。", "你想哪天去？"]
        events = [f"data: {json.dumps({'text': w})}\n\n" for w in words] + ['event: done\ndata: {"support": false}\n\n']
        return route.fulfill(status=200, content_type="text/event-stream", body="".join(events))

    heard = []

    def listen(route):
        heard.append(route.request.post_data_buffer)
        route.fulfill(json={"text": "我哥会陪我去", "tone": {}, "seconds": 1})

    page.route("**/api/talk", answer)
    page.route("**/api/listen", listen)
    page.reload()
    box.fill("我想学游泳，又怕水")
    say.click()
    expect(page.get_by_text("大约 8 秒后再试")).to_be_visible()
    expect(box).to_have_value("我想学游泳，又怕水")  # 写的还在
    say.click()
    expect(page.locator(".talk-line").last).to_contain_text("你想哪天去？")
    expect(box).to_be_focused()
    shot("说说话-第一轮")

    page.get_by_role("button", name="用麦克风说").click()
    done = page.get_by_role("button", name="说完了")
    expect(done).to_be_visible()
    page.wait_for_timeout(600)
    done.click()
    expect(box).to_have_value("我哥会陪我去")
    assert heard[0][:4] == b"RIFF" and int.from_bytes(heard[0][24:28], "little") == 16000 and len(heard[0]) > 8000
    for words in (None, "下周", "我去订票"):
        if words:
            box.fill(words)
        say.click()
        expect(page.locator(".talk-log")).to_have_attribute("aria-busy", "false")
    assert [len(a["history"]) for a in asked] == [0, 2, 4, 6]
    assert "不要再提问" in asked[-1]["text"] and "不要再提问" not in json.dumps(asked[-1]["history"], ensure_ascii=False)
    expect(page.locator(".talk-line").last).to_contain_text("怕水，也想学。")
    expect(page.locator(".talk-line").last).not_to_contain_text("你想哪天去")
    expect(box).to_have_count(0)
    shot("说说话-收尾")
    page.get_by_role("button", name="好了").click()
    expect(page.locator(".app-header")).to_be_hidden()
    page.get_by_role("button", name="回到页面").click()
    expect(page.locator(".app-header")).to_be_visible()
    context.close()
