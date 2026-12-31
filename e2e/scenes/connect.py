"""发出连接、写信、一起走完深度链接。"""

from playwright.sync_api import expect


def prepare(kit):
    kit.matching()


def run(kit):
    page, click = kit.page, kit.click
    kit.goto(f"/match/{kit.item()['exploration']['id']}")
    click("发起连接")
    page.get_by_label("想先对").fill("你好，我也一直想去看一次日出。")
    click("发出连接请求")
    kit.shot("连接-等待对方")
    click("模拟对方接受")
    letter = page.get_by_label("写给")
    letter.fill("你一般几点出发？")
    letter.press("Enter")
    expect(page.locator(".ui-chat-line")).to_have_count(2)
    kit.shot("连接-往来")

    click("邀请 ")
    click("模拟对方接受")
    for n, answer in enumerate(["头灯买了两只，一直没拆。", "其实是想和他多待一会儿。", "不用说话，一起走就好。"], 1):
        page.locator(".conn-form textarea").fill(answer)
        click("写好了")
        expect(page.locator(".conn-answers")).to_have_count(n)
    page.locator(".conn-together textarea").fill("周六早上各自走到附近的高处，拍一张天亮的照片。")
    click("写下来")
    page.locator(".conn-first-step").scroll_into_view_if_needed()
    kit.shot("深度链接-第一步")
