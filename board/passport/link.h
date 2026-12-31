// 和电脑说话。所有网络请求都在这一个任务里，按键和录音在 loop() 里，谁也不等谁。
// 协议见 board/PROTOCOL.md。只用 ESP32 Arduino 自带的库。
#pragma once
#include <Arduino.h>
#include <ESPmDNS.h>
#include <WiFi.h>
#include <atomic>
#include <freertos/queue.h>
#include <freertos/stream_buffer.h>
#include "face.h"

enum class Ask : uint8_t { Tap, Next, Previous, Peek, Talk };

class Link {
 public:
  explicit Link(Face& face) : face_(face) {}

  bool begin() {
    retryAt_ = showUntil_ = millis();
    asks_ = xQueueCreate(4, sizeof(Ask));
    sound_ = xStreamBufferCreate(SOUND_BYTES, 1);
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.setSleep(false);  // 省电模式会让每次请求慢上零点几秒
    WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
    xTaskCreate([](void* me) { static_cast<Link*>(me)->run(); }, "inflow", 8192, this, 1, nullptr);
    return sound_ != nullptr;
  }

  // ---- 下面这些给 loop() 用，都马上返回 ----

  void ask(Ask what) { xQueueSend(asks_, &what, 0); }
  bool online() const { return online_; }
  bool busy() const { return talking_; }  // 上一段录音还没有回音

  void clearSound() { xStreamBufferReset(sound_); }

  void addSound(const int16_t* samples, size_t count) {
    const size_t bytes = count * sizeof(int16_t);
    // 网络太慢、存不下了就整段丢掉；不能只塞半个采样，否则后面全是噪声
    if (xStreamBufferSpacesAvailable(sound_) < bytes) dropped_ += count;
    else xStreamBufferSend(sound_, samples, bytes, 0);
  }

  void startTalk() {
    dropped_ = 0;
    ended_ = false;
    talking_ = true;
    xQueueReset(asks_);
    ask(Ask::Talk);
  }

  void endTalk() { ended_ = true; }

  // 用一张小卡片说句话，过一会儿换回来
  void tell(uint16_t ground, const Words& big, const Words& small, uint32_t ms = 2500) {
    face_.card(ground, big, small, false);
    showUntil_ = millis() + ms;
    stale_ = true;
  }

 private:
  static constexpr size_t SOUND_BYTES = 48000;  // 一秒半的声音，够连上电脑、也够网络卡一下
  static constexpr int ROWS = 8;                // 屏幕一次画 8 行，约 4 KB；整屏要 150 KB，放不下
  struct Reply {
    int status = 0;
    long length = -1;
    String rev;
  };

  Face& face_;
  QueueHandle_t asks_ = nullptr;
  StreamBufferHandle_t sound_ = nullptr;
  std::atomic<bool> online_{false}, talking_{false}, ended_{false}, stale_{true};
  std::atomic<uint32_t> showUntil_{0}, dropped_{0};

  // 以下只有网络任务碰
  IPAddress host_;
  uint16_t port_ = 0;
  NetworkClient wait_;  // 长轮询那条连接，一直挂着
  bool waiting_ = false;
  uint32_t waitSince_ = 0, retryAt_ = 0, pause_ = 1000;
  int misses_ = 0, blanks_ = 0;
  const Words* carded_ = nullptr;  // 屏幕上现在是哪张卡片
  String known_, page_ = "clock";
  bool shielded_ = true;

  static bool before(uint32_t when) { return static_cast<int32_t>(when - millis()) > 0; }

  void run() {
    for (;;) {
      Ask what;
      if (xQueueReceive(asks_, &what, pdMS_TO_TICKS(20)) == pdTRUE) {
        if (what == Ask::Talk) talk();
        else if (port_) press(what);
      }
      if (!before(retryAt_)) step();
    }
  }

  // 走一小步就回来，好让按键插进来
  void step() {
    if (WiFi.status() != WL_CONNECTED) {
      hangUp();
      status(SEA, wordsWifi, wordsWifiMore);
      return later(500);
    }
    if (!port_) {
      if (!online_ && misses_ == 0) status(SEA, wordsFinding, wordsFindingMore);
      if (!find()) return miss();
    }
    if (!waiting_) {
      // 刚连上时马上要一次回音，之后才挂着等变化
      if (!open(wait_, "GET", String("/board/state?wait=") + (online_ ? "25" : "0") + "&seen=" + known_)) return miss();
      waiting_ = true;
      waitSince_ = millis();
    }
    if (wait_.available()) {
      Reply reply;
      String body;
      const bool ok = head(wait_, reply, 5000) && reply.status == 200 && read(wait_, reply, body);
      wait_.stop();
      waiting_ = false;
      if (!ok) return miss();
      misses_ = 0;
      pause_ = 1000;
      online_ = true;
      absorb(body);
    } else if (!wait_.connected() || millis() - waitSince_ > 35000) {
      return miss();
    }
    if (online_ && stale_ && !before(showUntil_)) {
      stale_ = false;
      if (paint("")) {
        blanks_ = 0;
      } else {
        stale_ = true;
        if (++blanks_ >= 3) status(CORAL, wordsOffline, wordsOfflineMore);  // 多半是电脑上跑着旧版
        later(500);
      }
    }
  }

  void later(uint32_t ms) { retryAt_ = millis() + ms; }

  void hangUp() {
    wait_.stop();
    waiting_ = false;
    online_ = false;
    stale_ = true;
  }

  // 没连上：断开，等一等再从头找电脑（它可能换了地址）
  void miss() {
    hangUp();
    port_ = 0;
    if (++misses_ >= 2) status(CORAL, wordsOffline, wordsOfflineMore);
    later(pause_);
    pause_ = min<uint32_t>(pause_ * 2, 8000);
  }

  // 同一张卡片不重复画，免得一闪一闪
  void status(uint16_t ground, const Words& big, const Words& small) {
    if (carded_ == &big) return;
    carded_ = &big;
    face_.card(ground, big, small, ground == SEA);
  }

  // 电脑一直在广播 _lifelist._tcp；找不到就用 secrets.h 里写死的地址
  bool find() {
    static bool ready = false;
    if (!ready) ready = MDNS.begin("inflow-passport");
    IPAddress fixed;
    const bool hasFixed = strlen(COMPUTER_IP) && fixed.fromString(COMPUTER_IP);
    const int found = ready ? MDNS.queryService("lifelist", "tcp") : 0;
    for (int i = 0; i < found; i++) {
      const IPAddress address = MDNS.address(i);
      if (address == IPAddress(0, 0, 0, 0)) continue;
      // 现场可能有好几台电脑都开着，写死了地址就认准那一台
      if (hasFixed && !(address == fixed)) continue;
      // 关掉的服务有时还在广播旧端口，所以要真的敲得开门才算找到
      if (tryDoor(address, MDNS.port(i))) break;
    }
    if (!port_ && hasFixed) tryDoor(fixed, COMPUTER_PORT);
    if (port_) Serial.printf("computer %s:%u\n", host_.toString().c_str(), port_);
    return port_ != 0;
  }

  bool tryDoor(IPAddress address, uint16_t port) {
    NetworkClient c;
    if (!c.connect(address, port, 1500)) return false;
    host_ = address;
    port_ = port;
    return true;
  }

  // ---- 一次请求 ----

  bool open(NetworkClient& c, const char* method, const String& path, const String& more = "") {
    if (!c.connect(host_, port_, 4000)) return false;
    c.setNoDelay(true);
    String head = String(method) + " " + path + " HTTP/1.1\r\nHost: " + host_.toString() + ":" + String(port_) +
                  "\r\nConnection: close\r\n" + more;
    if (strlen(BOARD_TOKEN)) head += "Authorization: Bearer " BOARD_TOKEN "\r\n";
    head += "\r\n";
    return write(c, head.c_str(), head.length());
  }

  static bool write(NetworkClient& c, const void* data, size_t size) {
    return c.write(static_cast<const uint8_t*>(data), size) == size;
  }

  // 收满 size 个字节；对方断开或超过 ms 没收满就算失败
  static bool fill(NetworkClient& c, void* into, size_t size, uint32_t ms) {
    uint8_t* at = static_cast<uint8_t*>(into);
    const uint32_t start = millis();
    while (size) {
      const int got = c.available() ? c.read(at, size) : 0;
      if (got > 0) {
        at += got;
        size -= got;
      } else if (millis() - start > ms || (!c.connected() && !c.available())) {
        return false;
      } else {
        delay(1);
      }
    }
    return true;
  }

  static bool head(NetworkClient& c, Reply& reply, uint32_t ms) {
    char line[160];
    for (int row = 0; row < 40; row++) {
      size_t n = 0;
      for (char ch;;) {
        if (!fill(c, &ch, 1, ms)) return false;
        if (ch == '\n') break;
        if (ch != '\r' && n < sizeof(line) - 1) line[n++] = ch;
      }
      line[n] = 0;
      if (row == 0) reply.status = n > 12 ? atoi(line + 9) : 0;  // HTTP/1.1 200 OK
      else if (n == 0) return reply.status > 0;
      else if (!strncasecmp(line, "content-length:", 15)) reply.length = atol(line + 15);
      else if (!strncasecmp(line, "x-rev:", 6)) {
        reply.rev = line + 6;
        reply.rev.trim();
      }
    }
    return false;
  }

  static bool read(NetworkClient& c, const Reply& reply, String& body) {
    static char text[2049];
    if (reply.length < 0 || reply.length >= static_cast<long>(sizeof(text))) return false;
    if (!fill(c, text, reply.length, 5000)) return false;
    text[reply.length] = 0;
    body = text;
    return true;
  }

  // 只要四样：rev、page、shielded、icon。用户写的字里引号都带反斜杠，不会被认错
  static String field(const String& json, const char* name) {
    const String key = String("\"") + name + "\":\"";
    const int at = json.indexOf(key);
    if (at < 0) return "";
    const int from = at + key.length();
    return json.substring(from, json.indexOf('"', from));
  }

  void absorb(const String& json) {
    const String rev = field(json, "rev");
    if (rev != known_) stale_ = true;
    known_ = rev;
    page_ = field(json, "page");
    shielded_ = json.indexOf("\"shielded\":false") < 0;
  }

  static String newId() {
    char id[25];
    snprintf(id, sizeof(id), "%08lx%08lx", static_cast<unsigned long>(esp_random()), static_cast<unsigned long>(esp_random()));
    return id;
  }

  // ---- 屏幕：一边下载一边画 ----

  bool paint(const String& said) {
    static uint16_t pixels[Face::WIDTH * ROWS];
    NetworkClient c;
    Reply reply;
    if (!open(c, "GET", "/board/screen?rev=" + known_ + "&said=" + said) || !head(c, reply, 8000)) return false;
    if (reply.status != 200 || reply.length != Face::WIDTH * Face::HEIGHT * 2) return false;
    carded_ = nullptr;
    for (int y = 0; y < Face::HEIGHT; y += ROWS) {
      if (!fill(c, pixels, sizeof(pixels), 5000)) return false;
      // 画到一半开始录音，或者 loop() 放了一张卡片：让给它，过后重画
      if (before(showUntil_) || !face_.rows(y, pixels, ROWS)) return false;
    }
    known_ = reply.rev;  // 画的是此刻最新的那一版
    return true;
  }

  // ---- 按键 ----

  void press(Ask what) {
    const char* kind = what == Ask::Tap        ? "tap"
                       : what == Ask::Next     ? "swipe_left"
                       : what == Ask::Previous ? "swipe_right"
                       : shielded_             ? "raise"
                                               : "lower";
    const String body = String("{\"kind\":\"") + kind + "\"}";
    const String more = "Content-Type: application/json\r\nContent-Length: " + String(body.length()) + "\r\nX-Request-Id: " + newId() + "\r\n";
    // 没收到回复就用同一个编号重发，电脑不会做两遍
    for (int attempt = 0; attempt < 2; attempt++) {
      NetworkClient c;
      Reply reply;
      String json;
      if (open(c, "POST", "/board/events", more) && write(c, body.c_str(), body.length()) && head(c, reply, 5000)) {
        if (reply.status == 200 && read(c, reply, json)) moved(json);
        else Serial.printf("event %s: %d\n", kind, reply.status);
        showUntil_ = millis();
        return;
      }
    }
    miss();
  }

  // 自己刚改了状态，挂着的那条长轮询已经过时，重新挂
  void moved(const String& json) {
    absorb(json);
    wait_.stop();
    waiting_ = false;
  }

  // ---- 按住说话：声音从 loop() 流进 sound_，这里一段段送出去 ----

  void talk() {
    const String id = newId();
    // 正在回答问题或和数字人聊天时，这句话是回答；其它页面就是「做成了一件事」
    const char* kind = page_ == "explore" || page_ == "twin" ? "voice" : "moment";
    NetworkClient c;
    bool ok = port_ && open(c, "POST", String("/board/voice?kind=") + kind,
                            "Content-Type: audio/wav\r\nTransfer-Encoding: chunked\r\nX-Request-Id: " + id + "\r\n");
    ok = ok && chunk(c, wavHead(), 44);
    static uint8_t piece[1024];
    size_t sent = 0;
    for (;;) {
      const bool last = ended_;  // 先看有没有松手，再去取：这样取空了就真的没有了
      const size_t got = xStreamBufferReceive(sound_, piece, sizeof(piece), pdMS_TO_TICKS(last ? 0 : 50));
      if (got) {
        ok = ok && chunk(c, piece, got);  // 断了也接着取完，免得留给下一次
        sent += got;
      } else if (last) {
        break;
      }
    }
    ok = ok && write(c, "0\r\n\r\n", 5);
    Reply reply;
    String json;
    // 第一次要等电脑把语音识别装进内存，可能要一两分钟
    ok = ok && head(c, reply, 130000) && reply.status == 200 && read(c, reply, json);
    c.stop();
    Serial.printf("talk %s: %u bytes, dropped %u, status %d, heap %u\n", kind, static_cast<unsigned>(sent),
                  static_cast<unsigned>(dropped_.load()), reply.status, static_cast<unsigned>(ESP.getFreeHeap()));
    if (ok) {
      const bool lit = json.indexOf("\"icon\":null") < 0;
      moved(json);
      showUntil_ = millis();
      if (paint(id)) showUntil_ = millis() + (lit ? 4000 : 12000);  // 没亮灯的多半是一段要读的话
    } else {
      tell(CORAL, wordsFailed, wordsFailedMore);
    }
    stale_ = true;  // 过一会儿换回平常的画面
    xQueueReset(asks_);
    talking_ = false;
  }

  static bool chunk(NetworkClient& c, const void* data, size_t size) {
    static uint8_t frame[1024 + 16];
    const int at = snprintf(reinterpret_cast<char*>(frame), 12, "%x\r\n", static_cast<unsigned>(size));
    memcpy(frame + at, data, size);
    memcpy(frame + at + size, "\r\n", 2);
    return write(c, frame, at + size + 2);
  }

  // 16 kHz、单声道、16 位。还不知道会说多久，两处长度都填 0xFFFFFFFF，电脑按收到的算
  static const uint8_t* wavHead() {
    static const uint8_t bytes[44] = {'R', 'I', 'F', 'F', 0xFF, 0xFF, 0xFF, 0xFF, 'W', 'A', 'V', 'E', 'f', 'm', 't', ' ',
                                      16, 0, 0, 0, 1, 0, 1, 0, 0x80, 0x3E, 0, 0, 0x00, 0x7D, 0, 0, 2, 0, 16, 0,
                                      'd', 'a', 't', 'a', 0xFF, 0xFF, 0xFF, 0xFF};
    return bytes;
  }
};
