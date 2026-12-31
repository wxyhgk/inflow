// 复制一份，改名叫 secrets.h，再填自己的。secrets.h 里有密码，不要发给别人，也不要上传。
#pragma once

#define WIFI_NAME "这里写 Wi-Fi 名"      // 必须是 2.4 GHz；iPhone 热点要打开「最大兼容性」
#define WIFI_PASSWORD "这里写 Wi-Fi 密码"

// 板子会自己找电脑，这里平时留空。自动找不到时才填电脑的 IP，例如 "192.168.1.23"
#define COMPUTER_IP ""
#define COMPUTER_PORT 8000

// python3 run.py --lan 不用填；只有用 python3 run.py --board（8001 端口）时才填它打印的配对密钥
#define BOARD_TOKEN ""
