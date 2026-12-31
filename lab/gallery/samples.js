import { bloom, climb, picture, seed, shatter } from "../../frontend/src/stage/acts/index.js";
import tree from "../../frontend/src/forms/tree/index.js";
import { breath, coral, flow, mycelium, nebula, shards, veins } from "../index.js";

const repo = (name, license) => ({ name, url: `https://github.com/${name}`, license });
const own = (name, url) => ({ name, url, license: "按论文或公开公式自己写" });

// 一屏一个。from 是从哪一幕开始演；speak 表示先说一句话再松手。
export const SAMPLES = [
  {
    id: "nebula", name: "星云", replaces: "替换「字碎成光点」", text: "在海边等到了一次日落", key: "sea", speak: true,
    note: "字散进一团混沌，转了一圈，忽然看清是一幅画。每件事落进不同的混沌。",
    form: tree, timeline: [nebula, { act: picture, seconds: 1.8 }, seed, climb, bloom],
    sources: [repo("Syntopia/StrangeAttractors", "MIT"), own("光尘：分形火焰论文", "https://flam3.com/flame_draves.pdf")],
  },
  {
    id: "flow", name: "风", replaces: "替换「字碎成光点」", text: "第一次一个人爬上了山顶", key: "hike", speak: true,
    note: "一阵风从左吹过，字化成彩色的烟，乱流里忽然落成一幅画。",
    form: tree, timeline: [flow, { act: picture, seconds: 1.8 }, seed, climb, bloom],
    sources: [repo("jwagner/simplex-noise.js", "MIT"), own("Curl Noise 论文", "https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf")],
  },
  {
    id: "shards", name: "碎玻璃", replaces: "替换「字碎成光点」和「显影」", text: "学会弹一首完整的吉他曲", key: "music", speak: true,
    note: "字裂成一把彩色玻璃，在空中翻飞，再一片一片合上。",
    form: tree, timeline: [shards, seed, climb, bloom],
    sources: [repo("mapbox/delaunator", "ISC")],
  },
  {
    id: "veins", name: "寻路", replaces: "替换「光爬树干」", text: "跑完了人生第一个十公里", key: "run", from: "veins",
    note: "光往上走，沿途炸出无数条摸索的细枝；到了，就只剩真正的那一根。",
    form: tree, timeline: [seed, veins, bloom],
    sources: [own("Space Colonization 论文", "http://algorithmicbotany.org/papers/colonization.egwnp2007.html")],
  },
  {
    id: "coral", name: "珊瑚花", replaces: "替换「灯亮起」", text: "给外婆做了一顿饭", key: "cook", from: "climb",
    note: "灯亮时，四周长出一朵起皱的珊瑚花，再像呼气一样散开。",
    form: tree, timeline: [seed, { act: climb, seconds: 0.8 }, coral],
    sources: [repo("adrianton3/differential-growth", "MIT")],
  },
  {
    id: "breath", name: "呼吸", replaces: "替换「按住说话的光球」", text: "和老朋友去了一趟泉州", key: "city", hold: true,
    note: "待机时是一缕慢慢变形的烟。按住它试试。",
    form: tree, timeline: [shatter, picture, seed, climb, bloom],
    sources: [own("Clifford 吸引子公式", "https://paulbourke.net/fractals/clifford/")],
  },
  {
    id: "mycelium", name: "脉络", replaces: "一种新的「形式」", text: "养了一只猫", key: "pet", from: "seed",
    note: "每件事是一处养分，活的菌丝自己找过去，连成一张会呼吸的网。",
    form: mycelium, timeline: [seed, climb, bloom],
    sources: [repo("fogleman/physarum", "MIT")],
  },
  {
    id: "whole", name: "连起来", replaces: "一整条新时间线", text: "在海边等到了一次日落", key: "sea", speak: true,
    note: "星云 → 显影 → 种子 → 寻路 → 珊瑚花，长在小树上。",
    form: tree, timeline: [nebula, { act: picture, seconds: 1.8 }, seed, veins, coral],
    sources: [],
  },
];

export const orbs = breath;
