"""角落里的模拟设备：打开、待机、收起。"""

from playwright.sync_api import expect


def run(kit):
    toggle = kit.page.locator(".app-device-toggle")
    kit.goto("/list")
    kit.device(True)
    expect(kit.screen).to_contain_text("看见未完的你")
    kit.shot("设备-待机")
    kit.page.keyboard.press("Escape")
    expect(toggle).to_have_attribute("aria-expanded", "false")
    expect(kit.screen).to_have_count(0)
    expect(toggle).to_be_focused()
