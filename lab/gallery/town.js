import scenes from "../../shared/scenes.json";
import { iconImage } from "../../frontend/src/icons/art.js";
import { acts, orb, sparks, veil, words } from "../../frontend/src/stage/layers/index.js";
import { climb, picture, seed as fall } from "../../frontend/src/stage/acts/index.js";
import icons from "../../frontend/src/themes/dopamine/icons.js";
import look from "../../frontend/src/themes/dopamine/tree.js";
import { island, nebula, planet, rise } from "../index.js";

// 会长大的地图：两种形式，拖件数、换种子、日夜。演的是正式页面同一套幕。
const FORMS = [island, planet];
const TIMELINE = [nebula, { act: picture, seconds: 1.2 }, fall, { act: climb, seconds: 1.3 }, rise];
const LINES = { run: "跑完了人生第一个十公里", sea: "在海边等到了一次日落", music: "学会弹一首完整的吉他曲", friend: "和老朋友喝了一下午咖啡", stars: "在山顶看了一夜的星星", birthday: "给妈妈过了一次生日", skydive: "从四千米的高空跳下来", city: "和老朋友去了一趟泉州" };
const $ = (selector) => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const canvas = $("canvas");
const state = { form: FORMS.find((f) => f.id === params.get("form")) ?? island, seed: Number(params.get("seed") ?? 1), count: Number(params.get("count") ?? 24), hour: Number(params.get("hour") ?? (params.get("sky") === "day" ? 10 : 21)), weather: params.get("weather") ?? "clear" };
const WEATHER = { clear: "晴天", rain: "下雨", snow: "下雪" };
let stage = null;
let turn = 0;
let timers = [];

// 虚构的一年：前几件挑得好认，后面打散；每九件左右有一件还没做到
const OWN = ["学会了吹口哨", "把阳台收拾干净", "戒掉了熬夜", "第一次上台讲话", "修好了旧收音机", "给十年后的自己寄信"]; // 认不出类别的
const FIRST = ["family", "sea", "run", "read", "camp", "music", "city", "friend", "swim", "plant", "stars", "birthday", "write", "skydive", "work", "love", "train", "ski", "photo", "cook", "hike", "pet", "home", "study", "cycle", "trip", "paint", "health"];
const chance = (n) => ((Math.sin(n * 127.1 + 11.7) * 43758.5453) % 1 + 1) % 1;
const itemAt = (i) => {
  const key = FIRST[(i + (i < FIRST.length ? (state.seed - 1) * 5 : Math.floor(chance(i + state.seed) * 28))) % FIRST.length];
  if (i % 6 === 4) return { id: `${state.seed}-${i}`, key: "sprout", title: OWN[Math.floor(i / 6) % OWN.length], done: true };
  const { label } = scenes.find((s) => s.key === key);
  const done = i % 9 !== 5;
  return { id: `${state.seed}-${i}`, key, title: done ? label : `还没${label}`, done };
};

for (const form of FORMS) {
  const button = Object.assign(document.createElement("button"), { type: "button", textContent: form.name });
  button.onclick = () => open({ form });
  $("#forms").append(button, " ");
}

function open(change) {
  Object.assign(state, change);
  timers.forEach(clearTimeout);
  stage?.destroy();
  stage = new state.form.Stage(canvas, {
    look: { ...look, layers: [veil, words, acts, orb, sparks], timeline: TIMELINE },
    form: state.form, seed: state.seed, hour: state.hour, weather: state.weather, still, onSky: sky, pulse() {}, onDone: paint,
    loadImage: (key) => iconImage(key, { id: "lab", icons }),
  });
  stage.setItems(Array.from({ length: state.count }, (_, i) => itemAt(i)));
  window.lab = { stage, state, open, say, mend };
  paint();
}

function sky({ night, warm, rain, snow }) {
  $(".day").style.opacity = 1 - night;
  $(".dusk").style.opacity = warm * (1 - night * 0.6);
  $(".rain").style.opacity = (rain * 0.8 + snow * 0.35) * (1 - night);
  document.body.toggleAttribute("data-day", night < 0.5 && warm < 0.6);
}

function paint() {
  const { items } = stage;
  const waiting = items.filter((i) => i.done === false).length;
  $("h1").textContent = state.form.title;
  $("#note").textContent = items.length ? `${items.length - waiting} 件做到了，${waiting} 块地还亮着灯在等。` : "这一年还空着。说一件，这里就开始热闹。";
  [...$("#forms").children].forEach((b, i) => b.setAttribute("aria-pressed", FORMS[i] === state.form));
  document.body.toggleAttribute("data-playing", Boolean(stage.show));
  $("#weather").textContent = WEATHER[state.weather];
  $("#hour").value = state.hour;
  $("#clock").textContent = `${Math.floor(state.hour)}:${String(Math.round((state.hour % 1) * 60)).padStart(2, "0")}`;
  $("#total").textContent = `${items.length} 件`;
  $("#many").value = items.length;
  $("#mend").hidden = !waiting;
  label(null);
  $("ul").replaceChildren(...items.map((item) => {
    const line = document.createElement("li");
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: item.done === false ? `${item.title}（还空着）` : item.title });
    button.onfocus = () => label(stage.look(item.id));
    button.onblur = () => label(stage.look(null));
    line.append(button);
    return line;
  }));
}

function label(near) {
  $("#label").hidden = !near;
  canvas.toggleAttribute("data-near", Boolean(near));
  if (!near) return;
  $("#label").textContent = near.item.title;
  Object.assign($("#label").style, { left: `${near.x}px`, top: `${near.y + near.r + 8}px` });
}

function say() {
  const keys = Object.keys(LINES);
  const key = keys[turn++ % keys.length];
  const chars = [...LINES[key]];
  timers.forEach(clearTimeout);
  stage.finish();
  stage.load(key);
  stage.hold(chars.length);
  document.body.toggleAttribute("data-playing", true);
  timers = chars.map((_, i) => setTimeout(() => stage.hear(chars.slice(0, i + 1).join("")), 60 * i));
  timers.push(setTimeout(() => stage.release({ id: `said-${turn}`, key, title: LINES[key] }), 60 * chars.length + 500));
}

// 遗憾做到了：楼从那块地基上长起来
function mend() {
  const one = stage.items.find((i) => i.done === false);
  if (!one) return;
  stage.setItems(stage.items.map((i) => (i === one ? { ...i, done: true, title: i.title.replace("还没", "") } : i)));
  stage.look(one.id);
  stage.hover = null;
  paint();
}

$("#say").onclick = say;
$("#mend").onclick = mend;
$("#seed").onclick = () => open({ seed: state.seed + 1 });
$("#hour").oninput = (e) => {
  state.hour = Number(e.target.value);
  stage.setSky(state);
  paint();
};
$("#weather").onclick = () => {
  const names = Object.keys(WEATHER);
  state.weather = names[(names.indexOf(state.weather) + 1) % names.length];
  stage.setSky(state);
  paint();
};
$("#many").oninput = (e) => {
  state.count = Number(e.target.value);
  timers.forEach(clearTimeout);
  stage.finish();
  stage.seen = null; // 拖件数时不逐件上演
  stage.items = [];
  stage.setItems(Array.from({ length: state.count }, (_, i) => itemAt(i)));
  paint();
};
canvas.addEventListener("pointermove", (e) => label(stage.point(e.clientX, e.clientY)));
canvas.addEventListener("click", (e) => label(stage.point(e.clientX, e.clientY)));
canvas.addEventListener("pointerleave", () => label(null));
addEventListener("resize", () => stage.resize());
open({});
