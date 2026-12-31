import os
from datetime import date


def today() -> date:
    """本机日期；可用 LIFELIST_TODAY=YYYY-MM-DD 固定，便于演示和测试。"""
    fixed = os.environ.get("LIFELIST_TODAY")
    return date.fromisoformat(fixed) if fixed else date.today()


def current_year() -> int:
    return today().year
