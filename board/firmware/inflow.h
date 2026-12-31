// FoloToy AI Passport 不用这个，用 board/passport/。
// 把 inflow 接进带 PSRAM 的 ESP32-S3 的固件。放进 Arduino 工程，和 .ino 同一个目录。
// 只用 ESP32 Arduino 自带的 WiFi、HTTPClient、ESPmDNS，另需 ArduinoJson（7.x）。协议见 board/PROTOCOL.md。
//
//   Inflow inflow;
//   inflow.onScreen = [](const InflowScreen& s) { 把 s.title、s.body、s.hint 画到圆屏上 };
//   inflow.onSpoken = [](const String& words) { 要播报的话 };
//   inflow.begin("Wi-Fi 名", "密码");        // 自己找电脑；找不到时用第三个参数填 "192.168.x.x"
//   inflow.send("tap");                       // tap double_tap swipe_left swipe_right raise lower mute
//   inflow.say("跑完十公里");                 // 记下一件做过的事
//   inflow.speak(samples, count);             // 录音：16 kHz 单声道 16 位；电脑听成文字再记下
//
// 圆屏的内容在另一个任务里一直等着，网页上一动，onScreen 就会被叫到。
// 注意 onScreen 和 onSpoken 不在 loop() 那个任务里：LVGL 这类库要先加锁，或者先存下来、回到 loop() 里再画。
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>
#include <ESPmDNS.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <functional>

struct InflowScreen {
  String page, title, body, hint;
  int index = 0, count = 0;
  bool shielded = true, muted = false;
};

class Inflow {
 public:
  std::function<void(const InflowScreen&)> onScreen;
  std::function<void(const String&)> onSpoken;
  std::function<void(bool)> onLink;  // 连上了、断开了

  void begin(const char* ssid, const char* password, const char* host = "", uint16_t port = 8000) {
    host_ = host;
    port_ = port;
    fixed_ = host_.length() > 0;
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.begin(ssid, password);
    xTaskCreatePinnedToCore([](void* me) { static_cast<Inflow*>(me)->watch(); }, "inflow", 8192, this, 1, nullptr, 0);
  }

  bool send(const char* kind) { return event(kind, ""); }
  bool say(const String& text) { return event("moment", text); }
  bool ask(const String& text) { return event("voice", text); }

  // samples 最多 60 秒；会在 PSRAM 里另占一份同样大的内存，发完就放掉
  bool speak(const int16_t* samples, size_t count, const char* kind = "moment") {
    const uint32_t bytes = count * 2, total = bytes + 44;
    uint8_t* wav = static_cast<uint8_t*>(ps_malloc(total));
    if (!wav) return false;
    const auto put = [wav](int at, uint32_t value, int size) {
      for (int i = 0; i < size; i++) wav[at + i] = (value >> (8 * i)) & 255;
    };
    memcpy(wav, "RIFF", 4);
    put(4, total - 8, 4);
    memcpy(wav + 8, "WAVEfmt ", 8);
    put(16, 16, 4);
    put(20, 1, 2);
    put(22, 1, 2);
    put(24, 16000, 4);
    put(28, 32000, 4);
    put(32, 2, 2);
    put(34, 16, 2);
    memcpy(wav + 36, "data", 4);
    put(40, bytes, 4);
    memcpy(wav + 44, samples, bytes);
    const bool ok = post(String("/board/voice?kind=") + kind, "audio/wav", wav, total);
    free(wav);
    return ok;
  }

 private:
  String host_, seen_;
  uint16_t port_ = 8000;
  bool fixed_ = false, linked_ = false;

  String url(const String& path) const { return "http://" + host_ + ":" + String(port_) + path; }

  void link(bool on) {
    if (on == linked_) return;
    linked_ = on;
    if (onLink) onLink(on);
  }

  // 电脑一直在广播 _lifelist._tcp，换了 Wi-Fi 也不用改地址
  bool find() {
    if (fixed_) return true;
    static bool ready = false;
    if (!ready) ready = MDNS.begin("inflow-board");
    if (!ready || MDNS.queryService("lifelist", "tcp") < 1) return false;
    host_ = MDNS.address(0).toString();
    port_ = MDNS.port(0);
    return host_ != "0.0.0.0";
  }

  bool event(const char* kind, const String& text) {
    JsonDocument body;
    body["kind"] = kind;
    if (text.length()) body["text"] = text;
    String json;
    serializeJson(body, json);
    return post("/board/events", "application/json", reinterpret_cast<uint8_t*>(&json[0]), json.length());
  }

  // 没收到回复就用同一个编号重发，电脑不会记两遍
  bool post(const String& path, const char* type, uint8_t* body, size_t size) {
    if (!host_.length()) return false;
    const String id = String(esp_random(), HEX) + String(esp_random(), HEX);
    for (int attempt = 0; attempt < 3; attempt++) {
      HTTPClient http;
      http.setConnectTimeout(4000);
      http.setTimeout(30000);
      if (http.begin(url(path))) {
        http.addHeader("Content-Type", type);
        http.addHeader("X-Request-Id", id);
        const int status = http.POST(body, size);
        if (status > 0) {
          const bool ok = status == 200;
          if (ok) read(http.getString(), true);
          http.end();
          return ok;
        }
        http.end();
      }
      delay(1000 * (attempt + 1));
    }
    return false;
  }

  bool read(const String& json, bool reply) {
    JsonDocument data;
    if (deserializeJson(data, json)) return false;
    if (!reply) seen_ = data["rev"].as<String>();
    InflowScreen s;
    s.page = data["page"].as<String>();
    s.title = data["screen"]["title"].as<String>();
    s.body = data["screen"]["body"].as<String>();
    s.hint = data["screen"]["hint"].as<String>();
    s.index = data["screen"]["index"] | 0;
    s.count = data["screen"]["count"] | 0;
    s.shielded = data["shielded"] | true;
    s.muted = data["muted"] | false;
    if (onScreen) onScreen(s);
    const String spoken = reply ? data["spoken"].as<String>() : String();
    if (spoken.length() && spoken != "null" && !s.muted && onSpoken) onSpoken(spoken);
    return true;
  }

  // 一直问「有没有变化」，电脑最多等 25 秒才回
  void watch() {
    uint32_t pause = 1000;
    for (;;) {
      bool ok = false;
      if (WiFi.status() == WL_CONNECTED && (host_.length() || find())) {
        HTTPClient http;
        http.setConnectTimeout(4000);
        http.setTimeout(35000);
        if (http.begin(url("/board/state?seen=" + seen_ + "&wait=25"))) {
          if (http.GET() == 200) {
            const String json = http.getString();
            JsonDocument peek;
            // 内容没变就不重画
            ok = !deserializeJson(peek, json) && (peek["rev"].as<String>() == seen_ || read(json, false));
          }
          http.end();
        }
        if (!ok && !fixed_) host_ = "";  // 电脑可能换了地址，重新找
      }
      link(ok);
      pause = ok ? 1000 : min<uint32_t>(pause * 2, 30000);
      delay(ok ? 10 : pause);
    }
  }
};
