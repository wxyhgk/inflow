"""从一件遗憾开始，三个问题，其中一问在设备上回答，最后由本人确认。"""

from playwright.sync_api import expect


def run(kit):
    page, screen = kit.page, kit.screen
    kit.goto("/list")
    kit.click("从这件事开始")
    page.locator("#explore-answer").fill("爸爸在旁边，我们都没说话，但很安心")
    kit.shot("探索-第一问")
    kit.click("下一个问题")
    expect(page.get_by_text("第 2 个问题")).to_be_visible()

    kit.device(True)
    kit.click("下一页")
    kit.click("下一页")
    expect(screen).to_contain_text("第 2 问")
    expect(screen).not_to_contain_text("爸爸")
    kit.shot("设备-遮挡中")
    kit.click("抬起看")
    expect(screen).to_contain_text("爸爸")
    kit.click("说话", exact=True)
    page.get_by_label("对设备说").fill("总说忙，一拖再拖")
    kit.shot("设备-聆听中")
    kit.click("说完了")
    expect(screen).to_contain_text("第 3 问")
    kit.click("放下遮住")
    expect(screen).not_to_contain_text("爸爸")
    kit.device(False)
    expect(page.get_by_text("第 3 个问题")).to_be_visible()

    page.locator("#explore-answer").fill("怕以后没有机会再和他一起待着")
    kit.click("写好了")
    first = page.locator(".explore-need").first
    expect(first).to_contain_text("陪伴")
    first.click()
    page.get_by_label("用自己的话说").fill("我想要的不是日出，是和他待在一起。")
    kit.shot("探索-由我决定")
    kit.click("确认是「陪伴」")
    kit.shot("探索-已确认")
    kit.click("去看谁也有同样的心愿")
    expect(page.get_by_label("写一句愿意让对方看到的话")).to_be_visible()
