import world from "../../frontend/src/forms/world/index.js";
import { distanceFor } from "../../frontend/src/forms/town/camera.js";
import { iconImage } from "../../frontend/src/icons/art.js";
import { THEMES } from "../../frontend/src/themes/index.jsx";
import { smooth } from "./time.js";

// 产品自己的星球，换成由外面给镜头和时间：同一个 t 画出来总是同一帧。
const NONE = new OffscreenCanvas(1, 1);
export const W = 1920, H = 1080, FINE = 1.5;
export const theme = THEMES[0];

export function planet(items, seed, neighbours = []) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;visibility:hidden`;
  document.body.append(canvas);
  const stage = new world.Stage(canvas, {
    look: theme.tree, form: world, loadImage: (key) => iconImage(key, theme), pulse() {}, onDone() {}, still: false, seed, hour: 13, signs: false,
  });
  cancelAnimationFrame(stage.frame);
  stage.dead = true;
  canvas.width = W * FINE;
  canvas.height = H * FINE;
  stage.g.setTransform(FINE, 0, 0, FINE, 0, 0);
  stage.setItems(items);
  if (neighbours.length) stage.setNeighbours(neighbours);
  stage.sky = { night: 0, warm: 0.1, turn: -0.25, rain: 0, snow: 0 };
  stage.detail = 1;
  const home = Math.log(330), far = Math.log(110);

  // px：星球的半径在画面上有多少像素；born[i]：第 i 件事第几秒长出来
  function look({ yaw, pitch, px, x, y, lift = 0 }) {
    const dist = distanceFor(stage.layout.radius, px, H);
    Object.assign(stage.camera.now, { yaw, pitch, dist, lift });
    Object.assign(stage.camera.goal, stage.camera.now);
    stage.middle = { x, y };
    stage.aim = { x, y };
    stage.fit();
    stage.space = smooth((home - Math.log(px)) / (home - far));
    stage.camera.lens(W, H, stage.middle);
  }
  function draw(t, pose, { born, pops, alone } = {}) {
    look(pose);
    stage.time = stage.air = t;
    stage.wide = true;
    stage.rising.clear();
    born?.forEach((at, i) => t < at + 1.4 && stage.rising.set(i, at));
    const { g } = stage;
    g.clearRect(0, 0, W, H);
    const [galaxy, town] = world.layers;
    if (!alone) {
      if (stage.album) [...stage.album.photos.values()].forEach((photo, i) => {
          photo.born = pops[i];
          photo.shown ??= photo.image;
          photo.image = t < pops[i] ? NONE : photo.shown; // 还没到它出现的时候
        });
      galaxy.draw(stage, g);
    }
    town.draw(stage, g, 0);
    return canvas;
  }
  const spotAt = (i, up = 0.3) => {
    const spot = stage.layout.spots[i];
    return { ...stage.camera.project(world.stand(spot, stage.layout, up)), hidden: world.hidden(spot, stage) };
  };
  return { stage, draw, spotAt, look };
}
export const facing = ({ x, y, z }) => ({ yaw: Math.atan2(y, x), pitch: Math.asin(z) });
