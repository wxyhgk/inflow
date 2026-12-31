"""小镇：点一栋楼、点亮一块空地、拉近再回来，手机、夜里、不能画 3D、减少动态效果都看一遍。"""

import datetime
import re

from playwright.sync_api import expect

from kit import PICKED

PLOT = "学会外婆的梅干菜扣肉"


def prepare(kit):
    kit.done("第一次一个人爬上了山顶", "和老朋友去了一趟泉州", "给外婆做了一顿饭", "学会弹一首完整的吉他曲", "跑完了人生第一个十公里")


def fresh(kit, hour=10, picked=True, **options):
    """另开一个没选过任何样子的浏览器，时间定在某一点钟。"""
    page = kit.page.context.browser.new_page(viewport=kit.page.viewport_size, locale="zh-CN", **options)
    if picked:
        page.add_init_script(PICKED)
    page.clock.install(time=datetime.datetime(2026, 12, 31, hour))
    return page


def run(kit):
    root = lambda page: page.locator("html")
    day = fresh(kit)
    day.goto(f"{kit.base}/#/tree")
    expect(root(day)).to_have_attribute("data-sky", "day")
    words, tally = day.locator(".tree-words"), day.locator(".tree-words p").first
    expect(tally).to_contain_text("栋楼")
    day.wait_for_timeout(1500)
    day.screenshot(path=kit.out / "01-白天.png")

    # 用鼠标扫过画面，找到一栋楼，点开再收起
    box = day.viewport_size
    day.mouse.move(box["width"] * 0.6, box["height"] * 0.66)  # 先拉近：远看时小楼点不准，点到的是一片地
    day.mouse.wheel(0, -700)
    day.wait_for_timeout(1500)
    label = day.locator(".tree-label")
    for step in range(200):
        x, y = box["width"] * (0.3 + 0.05 * (step % 13)), box["height"] * (0.3 + 0.02 * (step // 13))
        day.mouse.move(x, y)
        if label.count():
            break
    title = label.inner_text()
    day.mouse.click(x, y)
    view = day.get_by_role("dialog", name=title)
    expect(view).to_be_visible()
    day.keyboard.press("Escape")
    expect(view).to_have_count(0)
    day.wait_for_timeout(800)
    whole = day.get_by_role("button", name="看整座岛")  # 收起以后镜头可能已经自己回去了
    if whole.count():
        whole.click()

    # 点亮一块空地
    before = tally.inner_text()
    plot = day.locator(".tree-list").get_by_role("button").filter(has_text=PLOT)
    expect(plot).to_contain_text("空地")
    plot.focus()
    day.keyboard.press("Enter")
    day.wait_for_timeout(1000)
    day.get_by_role("button", name="做到了，点亮它").click()
    expect(day.locator(".tree-status")).not_to_be_empty()  # 一句诗，或者「盖在岛上了」
    day.wait_for_timeout(1600)
    day.screenshot(path=kit.out / "02-点亮.png")
    expect(plot).not_to_contain_text("空地")
    day.get_by_role("button", name="好了").click()
    day.wait_for_timeout(4500)
    day.screenshot(path=kit.out / "03-只剩画面.png")
    day.get_by_role("button", name="回到页面").click()
    expect(words).to_be_visible()
    assert tally.inner_text() != before

    # 拉近时标题让开，按一下回到全景
    day.mouse.move(box["width"] * 0.6, box["height"] * 0.66)  # 手机上再往上是「问一句」
    day.mouse.wheel(0, -600)
    expect(words).to_be_hidden()
    day.get_by_role("button", name="看整座岛").click()
    expect(words).to_be_visible()
    day.close()

    # 连接了一个人：多一座邻岛，点它的牌子去那条连接
    kit.connected()
    name = kit.api("GET", "/neighbours")["neighbours"][0]["name"]
    near = fresh(kit)
    near.goto(f"{kit.base}/#/tree")
    island = near.get_by_role("list", name="连着的岛").get_by_role("button", name=name)
    expect(island).to_have_count(1)
    near.wait_for_timeout(2500)
    near.screenshot(path=kit.out / "06-邻岛.png")
    island.focus()
    near.keyboard.press("Enter")
    expect(near).to_have_url(re.compile(r"#/connections/\d+$"))
    near.close()

    night = fresh(kit, hour=22)
    night.goto(f"{kit.base}/#/tree")
    expect(root(night)).to_have_attribute("data-sky", "night")
    night.wait_for_timeout(2000)
    night.screenshot(path=kit.out / "04-夜里.png")
    night.close()

    # 第一次来：是我的世界，不问要哪种；自己点开能换，再来还是换过的
    first = fresh(kit, picked=False)
    first.goto(f"{kit.base}/#/tree")
    looks = first.get_by_role("dialog", name="换个样子")
    expect(first.get_by_role("heading", level=1)).to_have_text("我的世界")
    expect(looks).to_have_count(0)
    # 同一个画面，从一件事一路拉到银河
    first.wait_for_timeout(2000)  # 数据到了会重新取景，等它停下
    for way, times, name in (("走近", 2, "09-一件事"), ("拉远", 3, "10-银河")):
        for _ in range(times):
            first.get_by_role("button", name=re.compile(f"^{way}，看")).click()
            first.wait_for_timeout(1200)
        first.wait_for_timeout(1200)
        first.screenshot(path=kit.out / f"{name}.png")
    first.get_by_role("button", name="看整颗星球").click()
    first.get_by_role("button", name="换个样子").click()
    first.wait_for_timeout(1500)
    first.screenshot(path=kit.out / "07-第一次挑样子.png")
    looks.get_by_role("button", name="现代城市").click()
    expect(first.get_by_role("heading", level=1)).to_have_text("现代城市")
    first.keyboard.press("Escape")
    expect(looks).to_have_count(0)
    first.wait_for_timeout(1500)
    first.screenshot(path=kit.out / "08-现代城市.png")
    first.reload()
    expect(first.get_by_role("heading", level=1)).to_have_text("现代城市")
    expect(looks).to_have_count(0)
    first.close()

    # 主动选过的形式和主题不动
    chosen = fresh(kit)
    chosen.goto(f"{kit.base}/#/tree")
    chosen.evaluate("localStorage.setItem('lifelist-world', 'tree'); localStorage.setItem('lifelist-theme', 'dusk')")
    chosen.reload()
    expect(chosen.get_by_role("heading", level=1)).to_have_text("小树")
    expect(root(chosen)).to_have_attribute("data-theme", "dusk")
    chosen.close()

    # 没有 WebGL2：回到小树，选项里也没有画不了的
    plain = fresh(kit)
    plain.add_init_script("const old = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return kind === 'webgl2' ? null : old.call(this, kind, ...more) }")
    plain.goto(f"{kit.base}/#/tree")
    expect(plain.get_by_role("heading", level=1)).to_have_text("小树")
    plain.wait_for_timeout(1500)
    plain.screenshot(path=kit.out / "05-没有WebGL2.png")
    plain.goto(f"{kit.base}/#/about")
    expect(plain.get_by_role("radio", name="小树")).to_be_checked()
    expect(plain.get_by_role("radio", name="岛屿小镇")).to_have_count(0)
    plain.close()

    # 减少动态效果：隔两秒，画面一个像素都不变
    still = fresh(kit, reduced_motion="reduce")
    still.goto(f"{kit.base}/#/tree")
    expect(still.locator(".tree-words p").first).to_contain_text("栋楼")
    still.wait_for_timeout(2000)
    first = still.screenshot()
    still.wait_for_timeout(2000)
    assert still.screenshot() == first, "减少动态效果时画面还在动"
    still.close()
    print("  ✓ 点楼、点亮、拉近、夜里、选过的不动、没有 WebGL2、静止", flush=True)
