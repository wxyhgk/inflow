import { Ground as Planet } from "../planet/ground.js";
import { field, share } from "../town/ground.js";
import { PLACES, realmAt } from "./realms.js";

const parts = (color) => [16, 8, 0].map((k) => ((color >> k) & 255) / 255);
const tones = PLACES.map(({ grass }) => grass && parts(grass));
const WIDE = 1.02; // 陆上一件事带来多大一块地
const ISLE = 0.62; // 海里的一座小岛
const WET = 0.08; // 比这低就会泛白
const POND = 0.6; // 四面是地、比这浅的水洼填平：太浅了，整块都是浪花的白

const LEVEL = share(0.25); // 填到多高

// 地面：陆上的事连成一片大陆，海里的各是一座小岛，天上的不带来地。
export class Ground extends Planet {
  tone(side) {
    return tones[side];
  }

  bare(plan) {
    this.stamp(this.base, plan.start, WIDE, 1);
  }

  lay(sum, plan, i, grown) {
    const { spots, marks, branches, nodes } = plan;
    const wide = { land: WIDE, water: ISLE }[realmAt(spots[i].side)];
    if (!wide) return;
    if (!spots[i].afloat) this.stamp(sum, spots[i], wide, grown);
    for (const mark of marks) if (mark.step === i) this.stamp(sum, mark, wide, grown);
    this.road(sum, branches[i], nodes, Math.min(1, grown));
  }

  shape() {
    // 正在长的时候照上一次填的来，长完再找一遍
    if (this.fresh !== this.fresh) this.puddles();
    if (this.dry) for (const k of this.dry) this.sum[k] = Math.max(this.sum[k], LEVEL);
    super.shape();
  }

  // 找出水洼：低的地方连成一片一片，不深也不大的就是
  puddles() {
    const { sum, wave, count } = this;
    const { from, to } = (this.beside ??= besides(this.index, count));
    const low = new Uint8Array(count);
    const deep = (k) => field(sum[k]) + wave[k] * 0.11 + 0.03;
    for (let k = 0; k < count; k++) low[k] = deep(k) < WET;
    this.dry = [];
    for (let k = 0; k < count; k++) {
      if (!low[k]) continue;
      low[k] = 0;
      const pond = [k];
      let least = 0;
      for (let i = 0; i < pond.length; i++) {
        least = Math.min(least, deep(pond[i]));
        for (let n = from[pond[i]]; n < from[pond[i] + 1]; n++) if (low[to[n]]) low[to[n]] = 0, pond.push(to[n]);
      }
      if (least > -POND) for (const one of pond) this.dry.push(one);
    }
  }
}

// 每个顶点挨着哪些顶点：k 的邻居是 to[from[k]] 到 to[from[k + 1] - 1]
function besides(index, count) {
  const from = new Uint32Array(count + 1);
  for (const k of index) from[k + 1]++;
  for (let k = 0; k < count; k++) from[k + 1] += from[k];
  const at = from.slice();
  const to = new Uint32Array(index.length);
  for (let i = 0; i < index.length; i += 3) for (let j = 0; j < 3; j++) to[at[index[i + j]]++] = index[i + ((j + 1) % 3)];
  return { from, to };
}
