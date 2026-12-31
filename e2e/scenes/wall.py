"""三块屏拼成一个世界：四位数加入、排顺序、开始、点一下传到每一块，刷新后还在原位。
再换成火车、一颗心、圆桌：每人点一座楼就开始，演完各自留下一点东西。

最后把三张截图按真实大小并排贴成一张，人眼看地平线有没有接上。
"""

from PIL import Image
from playwright.sync_api import expect

SCREENS = [("Mac", 1280, 800, 0.2), ("平板", 820, 1180, 0.193), ("手机", 390, 844, 0.16)]


def together(shots, out):
    """按毫米并排，下沿对齐；世界里的 14 毫米边框画成深色。"""
    scale = 4
    sizes = [(round(w * mm * scale), round(h * mm * scale)) for _, w, h, mm in shots]
    board = Image.new("RGB", (sum(w for w, _ in sizes) + 14 * scale * (len(shots) - 1), max(h for _, h in sizes)), (20, 20, 24))
    x = 0
    for (path, *_), (w, h) in zip(shots, sizes):
        board.paste(Image.open(path).convert("RGB").resize((w, h)), (x, board.height - h))
        x += w + 14 * scale
    board.save(out)


def run(kit):
    browser, pages = kit.page.context.browser, []
    for name, width, height, mm in SCREENS:
        page = browser.new_context(viewport={"width": width, "height": height}, locale="zh-CN").new_page()
        page.set_default_timeout(8000)
        page.on("pageerror", lambda e: kit.problems.append(f"脚本错误：{e}"))
        page.goto(f"{kit.base}/#/wall")
        pages.append(page)
    mac, pad, phone = pages

    mac.get_by_role("button", name="长画面").click()
    code = mac.locator(".wall-code strong").inner_text()
    for page in (pad, phone):
        page.get_by_label("另一块屏上的四位数").fill(code)
        page.get_by_role("button", name="加入").click()
        expect(page.locator(".wall-code")).to_contain_text(code)
    expect(mac.locator(".wall-place")).to_contain_text("共 3 块")
    for page, (_, _, _, mm) in zip(pages, SCREENS):  # 无头浏览器认不出设备，手动设成真实大小
        page.get_by_label("东西大小").fill(str(mm))

    # 手机从最右挪到最左
    for place in (2, 1):
        phone.get_by_role("button", name="往左").click()
        expect(phone.locator(".wall-place strong")).to_have_text(str(place))
    expect(mac.locator(".wall-place strong")).to_have_text("2")
    kit.count += 1
    phone.screenshot(path=kit.out / f"{kit.count:02d}-拼屏-排位置.png")

    order = [(phone, *SCREENS[2][1:]), (mac, *SCREENS[0][1:]), (pad, *SCREENS[1][1:])]

    def snap(name):
        shots = []
        for i, (page, w, h, mm) in enumerate(order):
            path = kit.out / f"拼屏-临时-{i}.png"
            page.screenshot(path=path)
            shots.append((path, w, h, mm))
        kit.count += 1
        together(shots, kit.out / f"{kit.count:02d}-{name}.png")
        for path, *_ in shots:
            path.unlink()

    mac.get_by_role("button", name="开始").click()
    for page in pages:
        expect(page.locator(".wall")).to_have_attribute("data-arranging", "false")
    phone.wait_for_timeout(1700)
    snap("拼屏-走在手机上")
    phone.wait_for_timeout(4500)
    snap("拼屏-走到电脑上")

    # 三块屏的钟要对得上，涟漪才会接着传
    clocks = [p.evaluate("() => performance.timeOrigin + performance.now()") for p in pages]
    assert max(clocks) - min(clocks) < 1000
    with mac.expect_response(lambda r: r.url.endswith("/ripple")) as sent:
        mac.locator(".wall-live").click(position={"x": 640, "y": 500})
    assert sent.value.status == 204
    mac.wait_for_timeout(350)
    snap("拼屏-点一下传开")

    # 换一种玩法，所有屏一起换；从左到右各点一座楼，点齐就开始
    mac.get_by_role("button", name="调整").click()
    for button, show, wait in (("火车", "train", 2600), ("一颗心", "heart", 3000), ("圆桌", "table", 5000)):
        mac.get_by_role("group", name="一起玩什么").get_by_role("button", name=button).click()
        for page in pages:
            expect(page.locator(".wall")).to_have_attribute("data-show", show)
            expect(page.locator(".wall-seat")).to_contain_text("点一座楼")
        for number, (page, w, h, _) in enumerate(order, 1):
            page.locator(".wall-live").click(position={"x": w / 2, "y": h * 0.45})
            if number < len(order):
                expect(page.locator(".wall-seat strong")).to_have_text(str(number))
        for page in pages:
            expect(page.locator(".wall")).to_have_attribute("data-arranging", "false")
        mac.wait_for_timeout(wait)
        snap(f"拼屏-{button}")
        expect(mac.locator(".wall")).to_have_attribute("data-done", "true", timeout=30000)
        snap(f"拼屏-{button}-以后")
    kept = mac.evaluate("localStorage['lifelist.met']")
    assert all(f'"{kind}"' in kept for kind in ("flag", "guest", "box")), kept

    mac.get_by_role("group", name="一起玩什么").get_by_role("button", name="长画面").click()
    mac.get_by_role("button", name="开始").click()
    expect(mac.locator(".wall")).to_have_attribute("data-arranging", "false")
    pad.reload()
    expect(pad.locator(".wall")).to_have_attribute("data-arranging", "false")
    pad.get_by_role("button", name="调整").click()
    expect(pad.locator(".wall-place strong")).to_have_text("3")  # 刷新不丢位置
    expect(pad.locator(".wall-place")).to_contain_text("共 3 块")
    phone.get_by_role("button", name="离开").click()
    expect(pad.locator(".wall-place")).to_contain_text("共 2 块")
    for page in pages:
        page.context.close()
