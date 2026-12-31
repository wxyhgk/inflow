// inflow × FoloToy AI Passport（ESP32-C3）。怎么装、怎么烧，见 board/PROTOCOL.md。
//
//   上键 / 下键：翻页          长按上键：显示 / 遮住
//   OK：下一条                按住 OK：说一件做过的事，松开就记下
//
// 画面由电脑画好送过来，板子只管显示、按键和录音。
#include <FoloToyAIPassport.h>

#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "把 secrets.example.h 复制成 secrets.h，填上 Wi-Fi 名和密码"
#endif
#if !ARDUINO_USB_CDC_ON_BOOT
#error "工具菜单里把 USB CDC On Boot 选成 Enabled，否则串口会占用屏幕的引脚"
#endif

#include "face.h"
#include "link.h"

using folotoy::Button;

constexpr uint32_t RATE = 16000;       // 这块板子的麦克风直接支持 16 kHz，不用换算
constexpr size_t PIECE = 160;          // 一次读 10 毫秒，读完就看一眼按键
constexpr uint32_t LONGEST = 55000;    // 电脑最多收 60 秒，留一点余量
constexpr float GAIN = 30.0f;          // 麦克风增益（0–42 分贝）；离嘴远、声音小就调大

folotoy::AIPassport passport;
Face face(passport.display);
Link computer(face);
bool screenReady = false, micReady = false;
bool capturing = false;  // 从按下 OK 就开始存声音，免得丢掉第一个字
bool talking = false;    // 按得够久，确定是在说话
uint32_t talkSince = 0, levelAt = 0, loudest = 0;

void setup() {
  Serial.begin(115200);
  folotoy::PassportConfig config;
  config.audio = true;
  config.sampleRate = RATE;
  config.brightness = 70;
  screenReady = passport.begin(config);
  micReady = screenReady && passport.audio.setMicrophoneGain(GAIN) && passport.audio.setVolume(0);
  if (!screenReady) {  // 麦克风坏了也要能看能翻页
    Serial.println(passport.lastError());
    config.audio = false;
    screenReady = passport.begin(config);
  }
  if (!screenReady) {
    Serial.println(passport.lastError());
    return;
  }
  passport.buttons.begin(40, 400);  // 三个键共用一根线，抖动时会认错，多等一会儿再算数
  face.begin();
  if (!computer.begin()) micReady = false;
  vTaskPrioritySet(nullptr, 2);  // 按键和录音排在网络前面
  Serial.printf("ready mic=%d heap=%u\n", micReady, static_cast<unsigned>(ESP.getFreeHeap()));
}

// 麦克风一直在转，先倒掉按下之前的旧声音
void startCapture() {
  int16_t old[PIECE];
  for (int i = 0; i < 12; i++)
    if (passport.audio.read(old, PIECE, 0) < PIECE) break;
  computer.clearSound();
  loudest = 0;
  capturing = true;
}

void capture() {
  int16_t samples[PIECE];
  const size_t got = passport.audio.read(samples, PIECE, 25);
  computer.addSound(samples, got);
  for (size_t i = 0; i < got; i++) loudest = max<uint32_t>(loudest, abs(static_cast<int>(samples[i])));
  if (talking && millis() - levelAt > 80) {
    face.hear(loudest);
    loudest = 0;
    levelAt = millis();
  }
}

void startTalk() {
  if (computer.busy()) return;
  if (!micReady) return computer.tell(CORAL, wordsNoMic, wordsNoMicMore);
  if (!computer.online()) return computer.tell(CORAL, wordsOffline, wordsOfflineMore);
  if (!capturing) return;
  talking = true;
  talkSince = millis();
  computer.startTalk();
  face.listening();
}

void loop() {
  if (!screenReady) return delay(100);
  passport.update();
  const auto& keys = passport.buttons;

  if (keys.wasPressed(Button::Ok) && micReady && !computer.busy()) startCapture();
  if (capturing) capture();
  if (keys.wasLongPressed(Button::Ok)) startTalk();
  if (talking && (!keys.isPressed(Button::Ok) || millis() - talkSince > LONGEST)) {
    face.thinking();  // 先换画面再放手，网络任务才会接着画结果
    computer.endTalk();
    talking = capturing = false;
  }
  if (!keys.isPressed(Button::Ok)) capturing = false;

  if (keys.wasClicked(Button::Ok)) computer.ask(Ask::Tap);
  if (keys.wasClicked(Button::Up)) computer.ask(Ask::Previous);
  if (keys.wasClicked(Button::Down)) computer.ask(Ask::Next);
  if (keys.wasLongPressed(Button::Up)) computer.ask(Ask::Peek);
  if (!capturing) delay(5);
}
