// 假的画布：接受所有画法，什么也不画，只记下画过哪些图标。
const gradient = () => ({ addColorStop: () => {} });
const context = (drawn) =>
  new Proxy(
    {
      createLinearGradient: gradient,
      createRadialGradient: gradient,
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      drawImage: (image) => image.key && drawn.push(image.key),
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(200) }),
    },
    {
      get: (own, key) => own[key] ?? (() => {}),
      set(own, key, value) {
        if (/Alpha|Width/.test(key)) if (!Number.isFinite(value)) throw new Error(`${key} 不是数：${value}`);
        if (/Style/.test(key)) if (!value) throw new Error(`${key} 是空的`);
        return true;
      },
    },
  );

class FakeCanvas {
  constructor(width = 300, height = 150) {
    Object.assign(this, { width, height, clientWidth: width, clientHeight: height, drawn: [] });
  }
  addEventListener() {}
  removeEventListener() {}
  getContext() {
    return (this.context ??= context(this.drawn));
  }
}

Object.assign(globalThis, {
  OffscreenCanvas: FakeCanvas,
  devicePixelRatio: 1,
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
});

const { Stage } = await import("../../src/stage/stage.js");

export async function setup({ look, form, still = false, size = [400, 300], more }) {
  const done = [];
  const stage = new (form.Stage ?? Stage)(new FakeCanvas(...size), {
    ...more,
    look,
    form,
    still,
    loadImage: async (key) => ({ key }),
    pulse: () => {},
    onDone: (item) => done.push(item.id),
  });
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 0.04) stage.step(0.04);
  };
  const say = async (id, title = "第一次一个人爬上了山顶") => {
    stage.hold(title.length);
    stage.hear(title);
    run(0.2);
    stage.release({ id, title, key: "hike" });
    await null; // 图片在下一个微任务里就绪
  };
  // 这一帧画了哪些图标
  const drawn = () => {
    stage.canvas.drawn.length = 0;
    stage.step(0.04);
    return [...stage.canvas.drawn];
  };
  return { stage, done, run, say, drawn };
}

export const item = (id) => ({ id, title: `第 ${id} 件`, key: "hike" });
export const lengthOf = (stage) => Math.max(...stage.timeline.map((cue) => cue.to));
