import { iconImage } from "../../frontend/src/icons/art.js";
import { acts, lamps, sparks, veil, words } from "../../frontend/src/stage/layers/index.js";
import { Stage } from "../../frontend/src/stage/stage.js";
import icons from "../../frontend/src/themes/dopamine/icons.js";
import look from "../../frontend/src/themes/dopamine/tree.js";
import { orbs, SAMPLES } from "./samples.js";

// 用正式页面的那个引擎（frontend/src/stage/stage.js）来演，能在这里跑，搬进去就能跑。
const HUNG = ["friend", "read", "trip", "family", "swim", "plant", "photo", "camp"].map((key, i) => ({ id: i + 1, key, title: key }));
const theme = { id: "lab", icons };
const canvas = document.querySelector("canvas");
const pages = document.querySelector("main");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let stage = null;
let now = -1;
let turn = 1;
let timers = [];

for (const [i, one] of SAMPLES.entries()) {
  const page = document.createElement("section");
  page.dataset.index = i;
  page.innerHTML = `<div class="card"><p class="kind"></p><h2></h2><p class="note"></p><p class="from"></p>
    <p class="act"><button data-do="again">重播</button><button data-do="seed">换种子</button></p></div>`;
  page.querySelector(".kind").textContent = `${i + 1} / ${SAMPLES.length}　${one.replaces}`;
  page.querySelector("h2").textContent = one.name;
  page.querySelector(".note").textContent = one.note;
  const from = page.querySelector(".from");
  for (const source of one.sources) {
    const link = Object.assign(document.createElement("a"), { href: source.url, textContent: source.name, target: "_blank", rel: "noreferrer" });
    const line = document.createElement("span");
    line.append(link, `　${source.license}`);
    from.append(line);
  }
  pages.append(page);
}

function open(index) {
  if (index === now) return;
  now = index;
  stop();
  stage?.destroy();
  const one = SAMPLES[index];
  stage = new Stage(canvas, {
    look: { ...look, layers: [lamps, veil, words, acts, orbs, sparks], timeline: one.timeline },
    form: one.form, still, pulse() {}, onDone() {},
    loadImage: (key) => iconImage(key, theme),
  });
  stage.setItems(HUNG);
  window.lab = { stage, SAMPLES, perform };
  if (new URLSearchParams(location.search).has("quiet")) return;
  timers.push(setTimeout(perform, 700));
}

function stop() {
  timers.forEach(clearTimeout);
  timers = [];
}

function perform() {
  const one = SAMPLES[now];
  stop();
  if (one.hold) return;
  const item = { id: `new-${turn}`, key: one.key, title: `${one.text}·${turn}` };
  stage.finish();
  stage.items = stage.items.filter((i) => typeof i.id === "number"); // 每次从同样的八盏灯开始
  stage.settle();
  stage.load(item.key);
  if (!one.speak) return void timers.push(setTimeout(() => stage.play(item, one.from), 150));
  const chars = [...one.text];
  stage.hold(chars.length);
  chars.forEach((_, i) => timers.push(setTimeout(() => stage.hear(chars.slice(0, i + 1).join("")), 60 * i)));
  timers.push(setTimeout(() => stage.release(item), 60 * chars.length + 650));
}

pages.addEventListener("click", (event) => {
  const action = event.target.dataset?.do;
  if (event.target.closest("a")) return;
  if (action === "seed") turn++;
  if (action || !SAMPLES[now].hold) perform();
});
pages.addEventListener("pointerdown", (event) => {
  if (!SAMPLES[now].hold || event.target.closest(".card")) return;
  stop();
  const chars = [...SAMPLES[now].text];
  stage.hold(chars.length);
  chars.forEach((_, i) => timers.push(setTimeout(() => stage.hear(chars.slice(0, i + 1).join("")), 250 + 130 * i)));
});
for (const name of ["pointerup", "pointercancel"])
  window.addEventListener(name, () => {
    if (!stage?.holding || !SAMPLES[now].hold) return;
    stop();
    stage.cancel();
  });
addEventListener("resize", () => {
  const index = now;
  now = -1;
  open(index);
});
const watch = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && open(Number(e.target.dataset.index))), { threshold: 0.6 });
[...pages.children].forEach((page) => watch.observe(page));
