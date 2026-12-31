"""对方的数字人，和本人授权的另一个自己。"""

from playwright.sync_api import expect


def prepare(kit):
    kit.connected()


def run(kit):
    page, click = kit.page, kit.click
    kit.goto("/twin/2")
    page.get_by_label("对数字人说").fill("你是真人吗？")
    click("发送")
    expect(page.locator(".ui-chat-line").last).to_contain_text("我是模拟数字人")
    kit.shot("数字人-对方")

    kit.goto("/twin")
    page.get_by_role("checkbox", name="陪伴").click()
    click("填入虚构样例")
    page.get_by_role("checkbox", name="我明白它只是模拟").click()
    kit.shot("数字人-本人授权")
    click("同意并开启")
    click("和另一个自己聊聊")
    page.get_by_label("对另一个自己说").fill("我还是想和爸爸去看一次日出，有人陪着就好。")
    page.get_by_label("对另一个自己说").press("Enter")
    expect(page.locator(".ui-chat-line")).to_have_count(2)
    kit.shot("数字人-另一个自己")
    kit.goto("/twin")
    click("撤回同意")
    kit.confirm("撤回同意")
    expect(page.get_by_text("你已经撤回同意")).to_be_visible()
    kit.shot("数字人-已撤回")
