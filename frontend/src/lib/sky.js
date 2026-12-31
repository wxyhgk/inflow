import { useSyncExternalStore } from "react";

// 天色和天气，都由数字算出来，不联网。
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 几点钟（0 到 24）→ night 夜有多深，warm 朝霞晚霞有多浓，turn 太阳偏到哪边（-1 早上，1 傍晚）
export function skyAt(hour) {
  const up = Math.sin(((hour - 6) / 12) * Math.PI);
  return { night: 1 - smooth(-0.22, 0.12, up), warm: smooth(-0.2, 0.06, up) * (1 - smooth(0.12, 0.6, up)), turn: Math.max(-1, Math.min(1, (hour - 12) / 7)) };
}

// 某一天的天气：同一天总是同一种。冬天下雪，别的季节下雨
export function weatherOf(date) {
  const x = Math.sin((date.getFullYear() * 372 + date.getMonth() * 31 + date.getDate()) * 127.1) * 43758.5453;
  const winter = [11, 0, 1].includes(date.getMonth());
  return x - Math.floor(x) < 0.25 ? (winter ? "snow" : "rain") : "clear";
}

// 此刻几点、什么天气。always 是主题定死的钟点：深色的主题总是夜里
export const skyNow = (always, date = new Date()) => ({ hour: always ?? date.getHours() + date.getMinutes() / 60, weather: weatherOf(date) });

export const toneOf = ({ hour, weather }) => {
  const { night, warm } = skyAt(hour);
  return { night, warm, rain: Number(weather === "rain"), snow: Number(weather === "snow") };
};

// 整个页面共用一片天：平时跟着钟点走；主页的画面可以临时接管（一开口，天就暗下来），用完还回去。
let [base, taken] = [toneOf({ hour: 12, weather: "clear" }), null];
const watchers = new Set();
const tell = () => watchers.forEach((callback) => callback());

export const sky = () => taken ?? base;
export const isNight = () => sky().night > 0.5;

export function setSky(tone) {
  base = tone;
  tell();
}

export function takeSky(tone) {
  taken = tone && { ...tone };
  tell();
}

export function watchSky(callback) {
  watchers.add(callback);
  return () => watchers.delete(callback);
}

export const useNight = () => useSyncExternalStore(watchSky, isNight);
