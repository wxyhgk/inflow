import { api as shared, del, get, patch, post } from "../lib/api.js";

// 从演示链接进来时，凭据写在地址里；平时是空的
let pass = "";
export const through = (key) => {
  pass = key ? `/shows/pass/${key}` : "";
};
export const eventsOf = (code, id) => `/api${pass}/walls/${code}/devices/${id}/events`;

export const api = {
  ...shared,
  wallClock: () => get("/walls/clock"),
  nearbyWalls: () => get("/walls/nearby"),
  createWall: (screen, show) => post("/walls", { ...screen, show }),
  joinWall: (code, screen, was) => post(`${pass}/walls/${code}/devices`, { ...screen, was }),
  adjustScreen: (code, id, b) => patch(`${pass}/walls/${code}/devices/${id}`, b),
  placeScreen: (code, id, to, side) => post(`${pass}/walls/${code}/devices/${id}/beside`, { to, side }),
  senseScreen: (code, id, found) => post(`${pass}/walls/${code}/devices/${id}/sensed`, found),
  signalWall: (code, id, data) => post(`${pass}/walls/${code}/devices/${id}/signal`, { data }),
  leaveWall: (code, id) => del(`${pass}/walls/${code}/devices/${id}`),
  myThings: (code, id) => get(`${pass}/walls/${code}/devices/${id}/mine`),
  bringThing: (code, id, item) => post(`${pass}/walls/${code}/devices/${id}/bring`, { item_id: item }),
  takeBack: (code, id) => del(`${pass}/walls/${code}/devices/${id}/bring`),
  chooseShow: (code, show) => post(`${pass}/walls/${code}/show`, { show }),
  placeStone: (code, spot) => post(`${pass}/walls/${code}/stones`, spot),
  takeStone: (code) => del(`${pass}/walls/${code}/stones/last`),
  layRogue: (code, screens) => post(`${pass}/walls/${code}/floor`, { screens }),
  stepRogue: (code, id, way) => post(`${pass}/walls/${code}/devices/${id}/step`, way),
  pickRogue: (code, id, perk) => post(`${pass}/walls/${code}/devices/${id}/pick`, { perk }),
  spinTable: (code, by) => post(`${pass}/walls/${code}/spin`, { by }),
  enterShow: (kind, body) => post(`/shows/${kind}/enter`, body),
  door: () => get("/door"), // 这台电脑在 Wi-Fi 上的地址，只有主人问得到
  arrangeWall: (code, on) => post(`${pass}/walls/${code}/arranging`, { on }),
  rippleWall: (code, x) => post(`${pass}/walls/${code}/ripple`, { x }),
};
