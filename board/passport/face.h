// 屏幕。两个任务都会画：网络任务画电脑送来的整屏，loop() 画「在听」。谁画谁先拿锁。
#pragma once
#include <FoloToyAIPassport.h>
#include <freertos/FreeRTOS.h>
#include <freertos/semphr.h>
#include "words.h"

constexpr uint16_t rgb(uint8_t r, uint8_t g, uint8_t b) { return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3); }
constexpr uint16_t WHITE = 0xFFFF, SUN = rgb(255, 201, 40), PINK = rgb(255, 127, 160), CORAL = rgb(255, 138, 61),
                   SEA = rgb(75, 180, 255), GRAPE = rgb(166, 124, 255), ROSE = rgb(219, 70, 110);

class Face {
 public:
  static constexpr int WIDTH = 240, HEIGHT = 320;

  explicit Face(folotoy::PassportDisplay& display) : d_(display) {}
  void begin() { lock_ = xSemaphoreCreateMutex(); }

  // 一块底色、一个圆、两行字。busy：三个点，正在忙；否则是感叹号，出了岔子
  void card(uint16_t ground, const Words& big, const Words& small, bool busy) {
    Turn turn(lock_);
    if (held_) return;
    plain(ground, big, small);
    if (busy) return dots(ground);
    d_.fillRoundRect(115, 74, 10, 34, 5, ground);
    d_.fillCircle(120, 120, 6, ground);
  }

  // 电脑画好的几行。正在录音时不画，返回 false
  bool rows(int y, uint16_t* pixels, int count) {
    Turn turn(lock_);
    if (held_) return false;
    d_.drawRGBBitmap(0, y, pixels, WIDTH, count);
    return true;
  }

  // 录音开始：从这里到 thinking()，屏幕只归录音用
  void listening() {
    Turn turn(lock_);
    held_ = true;
    plain(ROSE, wordsListening, wordsListeningMore);
    d_.fillRoundRect(110, 72, 20, 38, 10, ROSE);  // 话筒
    d_.fillRoundRect(118, 114, 4, 14, 2, ROSE);
    d_.fillRoundRect(108, 126, 24, 4, 2, ROSE);
    level(0);
  }

  // 声音越大，五根柱子越高
  void hear(uint32_t peak) {
    Turn turn(lock_);
    level(peak);
  }

  void thinking() {
    Turn turn(lock_);
    plain(GRAPE, wordsThinking, wordsThinkingMore);
    dots(GRAPE);
    held_ = false;
  }

 private:
  struct Turn {
    explicit Turn(SemaphoreHandle_t lock) : lock(lock) { xSemaphoreTake(lock, portMAX_DELAY); }
    ~Turn() { xSemaphoreGive(lock); }
    SemaphoreHandle_t lock;
  };

  void write(const Words& w, int y, uint16_t color) {
    d_.drawBitmap((WIDTH - w.width) / 2, y, w.bits, w.width, w.height, color);
  }

  void plain(uint16_t ground, const Words& big, const Words& small) {
    d_.fillRoundedScreen(ground);
    d_.fillCircle(120, 100, 48, WHITE);
    write(big, 176, WHITE);
    write(small, 234, WHITE);
  }

  void dots(uint16_t color) {
    for (int x : {100, 120, 140}) d_.fillCircle(x, 100, 6, color);
  }

  void level(uint32_t peak) {
    static const uint8_t share[] = {5, 8, 10, 8, 5};
    const int loud = peak > 8000 ? 30 : 4 + static_cast<int>(peak * 26 / 8000);
    for (int i = 0; i < 5; i++) {
      const int x = 85 + i * 15, tall = max(4, loud * share[i] / 10);
      d_.fillRect(x, 262, 10, 32, ROSE);
      d_.fillRoundRect(x, 278 - tall / 2, 10, tall, min(5, tall / 2), SUN);
    }
  }

  folotoy::PassportDisplay& d_;
  SemaphoreHandle_t lock_ = nullptr;
  bool held_ = false;  // 只在拿着锁时读写
};
