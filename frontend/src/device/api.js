import { api as shared, get, post, query } from "../lib/api.js";

export const api = {
  ...shared,
  device: () => get("/device"),
  deviceEvent: (kind, text) => post("/device/events", { kind, text }),
  deviceEvents: (limit) => get(`/device/events${query({ limit })}`),
};
