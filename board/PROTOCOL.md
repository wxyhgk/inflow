# 把板子接进 inflow

手里的板子是 **FoloToy AI Passport**：ESP32-C3，一块 240×320 的彩屏，上、下、OK 三个键，带麦克风。固件在 `board/passport/`。

**试过什么、没试过什么**：固件的代码在电脑上用替身硬件完整跑过一遍（连网、翻页、录音、断网重连），服务端也测过。但**还没有用 Arduino 编译过，也没有烧进过真板子**。屏幕颜色、按键手感、麦克风音量、真实 Wi-Fi 下的速度，都要拿到板子才知道。

## 它怎么工作

画面由电脑画好，一整张送过来，板子只管显示、按键和录音。板子里没有中文字库，也不需要。

```
按键、麦克风 → 板子 → Wi-Fi → 电脑上的 inflow（8000 端口）→ 同一份数据 → 网页和 iOS 立刻更新
```

| 按键 | 做什么 |
|---|---|
| 上 / 下，按一下 | 上一页 / 下一页：首页、清单、探索、同伴、数字人 |
| OK，按一下 | 看下一条 |
| **按住 OK** | 说一件做过的事，松开就记下。屏幕变红、写着「在听」；最长 55 秒 |
| 长按上键 | 显示 / 遮住私人内容。开机时是遮住的 |

在「探索」和「数字人」页按住 OK 说的话，算作回答，不会记成一件做过的事。遮住时，屏幕上不会有做过的事，也不会有刚说的原话。

## 第一次装

要装的东西都要你自己点头，这里没有替你装：

1. **Arduino IDE 2.x**，从 arduino.cc 下载。
2. 在 IDE 的「开发板管理器」里装 **esp32 by Espressif Systems**，选 **3.3.12**（官方库测过的版本）。文件很大，别等到现场再下。
3. 在「库管理器」里装 **Adafruit ST7735 and ST7789 Library**，它会问要不要一起装 **Adafruit GFX Library** 和 **Adafruit BusIO**，选全部安装。
4. 从 <https://github.com/FoloToy/ai-passport-arduino> 下载 ZIP，用「项目 → 导入库 → 添加 .ZIP 库」装上。它不在库管理器里。

不需要 ArduinoJson，其余都是 esp32 自带的。

### 先备份

第一次上传会换掉出厂的程序、启动程序和分区表。先用数据线接上电脑，把整块 Flash 存一份（装好第 2 步才有这个工具）：

```bash
"$(ls -d ~/Library/Arduino15/packages/esp32/tools/esptool_py/*/esptool | tail -1)" --chip esp32c3 --port /dev/cu.usbmodem* read_flash 0 0x800000 ~/passport-backup.bin
```

备份里有这块胸牌的身份数据，不要发给别人。官方也还没有验证过怎样恢复出厂固件，所以介意的话先问 FoloToy。

### 填 Wi-Fi

把 `board/passport/secrets.example.h` 复制成同一个文件夹里的 `secrets.h`，填上 Wi-Fi 名和密码。

- **必须是 2.4 GHz**，这块芯片连不上 5 GHz。
- 要输网页账号密码的那种 Wi-Fi 连不上。
- **很多场馆的 Wi-Fi 不让设备互相访问**，板子会一直停在「连不上电脑」。改用手机热点，电脑和板子都连它。iPhone 要在「个人热点」里打开「最大兼容性」，否则热点是 5 GHz。

### 上传

用 Arduino IDE 打开 `board/passport/passport.ino`，在「工具」菜单里选：

| 选项 | 选什么 |
|---|---|
| Board | ESP32C3 Dev Module |
| USB CDC On Boot | **Enabled**（不开的话编译会直接报错提醒） |
| Flash Size | 8MB (64Mb) |
| Partition Scheme | Huge APP (3MB No OTA/1MB SPIFFS) |
| CPU Frequency | 160MHz |
| Erase All Flash Before Sketch Upload | **Disabled**，选错会清掉胸牌的身份数据 |
| Port | 插上板子后多出来的那个 |

真正生效的分区表是文件夹里的 `partitions.csv`，照抄官方的，不要改；菜单里选 Huge APP 只是让 IDE 按 3 MB 检查大小。这一条是按 ESP32 核心的规矩推的，没有实际编译过；如果 IDE 仍说超过 1.25 MB，就要改用官方仓库里写的 arduino-cli 命令。

点上传。串口监视器选 115200，能看到 `ready`、`computer 192.168.…`。

## 每次用

```bash
python3 run.py --lan
```

电脑会自报家门，板子自己找到它，不用填地址。macOS 问是否允许接受连接时选允许。改过后端代码要重新启动这个服务，否则板子会显示「连不上电脑」。

`--lan` 没有登录：同一个 Wi-Fi 下的人都能看、能改。只在自己信得过的网络里用，不要映射到公网。

**演示前先对着板子说一句。** 电脑第一次要把语音识别装进内存，会慢一些，之后就快了。

## 屏幕上的字是什么意思

| 屏幕 | 怎么办 |
|---|---|
| 正在连 Wi-Fi | 名字或密码不对，或者网络不是 2.4 GHz |
| 正在找电脑 | 电脑没开 `--lan`，或者不在同一个 Wi-Fi |
| 连不上电脑 | 同上；或者服务没有重启；或者场馆不让设备互访，换手机热点。还不行就把电脑的 IP 填进 `secrets.h` 的 `COMPUTER_IP`，重新上传 |
| 没记上，再说一次 | 录音途中断了，或者电脑没能听成文字 |
| 麦克风没启动 | 关机再开；仍然不行时，看屏幕和翻页不受影响 |
| 全黑 | 看串口监视器里的报错 |

麦克风太轻或爆音：改 `passport.ino` 开头的 `GAIN`（0–42，现在是 30）。

## 没有板子时

```bash
python3 board/fake_board.py --url http://127.0.0.1:8000 --picture 屏幕.png
```

它走和真板子一样的接口。输入单击、左滑、右滑、抬起、放下，或者一句话，或者「录音 某个.wav」；屏幕每次变化都会存成图片。只想看一眼现在的画面，用 `--save 屏幕.png`。

## 接口

用 `--lan` 时在 8000 端口，不要密钥。也可以用 `python3 run.py --board` 单独开 8001 端口，那时每个请求都要带 `Authorization: Bearer 配对密钥`（启动时会打印，存在 `backend/data/board_token`）；这种方式不会自报家门，要在 `secrets.h` 里填地址、端口和密钥。

板子永远算作这台电脑的主人。规则都在 `services/device.py`，和网页里的模拟设备用同一份。

两个 POST 要带 `X-Request-Id`，每次操作换一个新编号。没收到回复时用**同一个编号**重发，电脑会给回上次的结果，不会记两遍（记最近 64 个，重启后清空）。

### 现在该显示什么：`GET /board/state?seen=<rev>&wait=25`

内容和 `seen` 不同就立刻返回；相同就等，最多 25 秒。把收到的 `rev` 填进下一次的 `seen`，等待时间要设得比 25 秒长。

```json
{"rev": "3fa9c1d20b7e", "page": "items", "shielded": true, "muted": false,
 "screen": {"title": "清单", "body": "有 5 件未完成", "hint": "抬起查看", "index": 0, "count": 5}}
```

`title` 最多 10 个字，`body` 最多 36 个字。`shielded` 为真时不会发出私人内容。

### 画好的整屏：`GET /board/screen?rev=<rev>`

正好 153600 个字节：240×320，从左上角开始一行一行，每个像素两个字节的 RGB565，**低字节在前**，也就是 ESP32 上 `uint16_t` 的样子，读进来可以直接交给 `drawRGBBitmap`。圆角外面已经涂黑。

- 画的永远是此刻的内容，回复头 `X-Rev` 说明是哪一版。
- 加上 `&said=<某次的 X-Request-Id>`，画的是那次操作的回应，例如「一盏灯亮了」。如果那次是抬起时说的、现在已经放下，就不画原话。
- 提示换成了这三个键的说法：圆屏说「抬起查看」，这里说「长按上键 查看」。
- 画图用 macOS 自带的功能和字体，没有新的依赖。换成别的系统会返回 501 `no_painter`，要另接画图库。

画面在 `backend/app/services/board_screen.py` 里改，改完重启服务，不用重新烧板子。

### 按键：`POST /board/events`

`{"kind": "tap"}`、`{"kind": "moment", "text": "跑完十公里"}`

| kind | 意思 |
|---|---|
| `tap` `double_tap` `swipe_left` `swipe_right` | 下一条、执行、下一页、上一页 |
| `raise` `lower` | 显示、遮住 |
| `mute` | 切换静音 |
| `moment` | 刚做过的一件事，长出一盏灯（要带 `text`） |
| `voice` | 命令或回答（要带 `text`） |

返回新的内容，另有 `spoken`（回应的话）、`icon`（新灯的图标，没有则为 null）和 `changed`。这块板子没有用到 `double_tap` 和 `mute`。

### 录音：`POST /board/voice?kind=moment`

一段 WAV：16 kHz、单声道、16 位，最长 60 秒。返回和上面一样；`kind=voice` 时当作命令或回答。

可以**边录边传**：用 `Transfer-Encoding: chunked`，先发 44 个字节的文件头，长度不知道就填 `0xFFFFFFFF`（或 0），再一段段发声音。

录音在这台电脑上听成文字，只在内存里经过，不保存。

### 出错时

都是 `{"detail": {"code", "message"}}`。

| 状态 | 意思 |
|---|---|
| 401 | 配对密钥不对 |
| 413 / 415 / 422 | 录音太长、格式不对、是空的 |
| 501 | 这台电脑没有语音识别，或不能画图 |
| 503 | 网页服务还没启动过 |

## 换成别的板子

带 PSRAM 的 ESP32-S3 可以从 `board/firmware/inflow.h` 开始：它收文字、自己画，录音先存进 PSRAM 再发，要另装 ArduinoJson。它**不能用在 AI Passport 上**，因为 C3 没有 PSRAM。这份也只在电脑上查过语法。
