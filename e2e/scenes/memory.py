"""点开一栋楼，放进一张照片，再收回去。"""

from playwright.sync_api import expect

from kit import png


def prepare(kit):
    kit.done("第一次一个人爬上了山顶", "和老朋友去了一趟泉州", "给外婆做了一顿饭", "学会弹一首完整的吉他曲", "跑完了人生第一个十公里")


def run(kit):
    page = kit.page
    kit.goto("/tree")
    lamp = kit.lamps.filter(has_text="第一次一个人爬上了山顶")
    lamp.focus()
    page.keyboard.press("Enter")
    view = page.get_by_role("dialog").filter(has=page.locator(".memory-view"))
    expect(view.locator(".memory-scene")).to_be_visible()
    kit.shot("点开一栋楼")

    view.locator("input[type=file]").set_input_files({"name": "a.png", "mimeType": "image/png", "buffer": png()})
    photo = view.locator(".memory-view img:not(.memory-scene)")
    expect(photo).to_be_visible()
    assert photo.evaluate("i => i.decode().then(() => i.naturalWidth)") == 64
    kit.shot("放进一张照片")

    with kit.refused(415):
        view.locator("input[type=file]").set_input_files({"name": "a.png", "mimeType": "image/png", "buffer": b"hello"})
    expect(view.get_by_role("alert")).to_contain_text("只支持")

    page.keyboard.press("Escape")
    expect(view).to_have_count(0)
    expect(lamp).to_be_focused()

    # 点画布上的楼也能打开；这次点外面收起
    at = page.evaluate("document.querySelector('.tree-label')?.getBoundingClientRect().toJSON()")
    assert at, "键盘选中的楼应当显示名字"
    page.wait_for_timeout(1500)  # 等镜头停下来
    page.mouse.click(at["x"] + at["width"] / 2, at["y"] - 28)
    expect(photo).to_be_visible()
    page.wait_for_timeout(900)
    page.mouse.click(8, 400)
    expect(view).to_have_count(0)
