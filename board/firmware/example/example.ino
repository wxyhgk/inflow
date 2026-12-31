// 最小的例子：先不管屏幕和触摸，用串口确认连得上。
// 把 inflow.h 放到这个目录里，填好 Wi-Fi（要 2.4 GHz），烧进去，打开 115200 的串口监视器。
// 输入 raise、tap、swipe_left 这些手势；输入别的话就记成一件做过的事。
#include "inflow.h"

Inflow inflow;

void setup() {
  Serial.begin(115200);
  inflow.onLink = [](bool on) { Serial.println(on ? "连上了" : "断开了"); };
  inflow.onScreen = [](const InflowScreen& s) { Serial.printf("( %s | %s | %s )\n", s.title.c_str(), s.body.c_str(), s.hint.c_str()); };
  inflow.onSpoken = [](const String& words) { Serial.println("播报：" + words); };
  inflow.begin("Wi-Fi 名", "Wi-Fi 密码");
}

void loop() {
  if (!Serial.available()) return delay(20);
  String line = Serial.readStringUntil('\n');
  line.trim();
  for (const char* kind : {"tap", "double_tap", "swipe_left", "swipe_right", "raise", "lower", "mute"})
    if (line == kind) return void(inflow.send(kind));
  if (line.length()) inflow.say(line);
}
