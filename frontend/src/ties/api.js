import { del, get, post } from "../lib/api.js";

export const api = {
  all: () => get("/ties"),
  set: (kind, people) => post("/ties", { kind, people }),
  drop: (id) => del(`/ties/${id}`),
};
