import { del, get, post, put } from "../lib/api.js";

export const api = {
  all: () => get("/cards"),
  write: (text) => put("/cards/mine", { text }),
  offer: (id, text) => post(`/cards/${id}`, text === undefined ? {} : { text }),
  refuse: (id) => post(`/cards/${id}/refuse`),
  told: (id) => post(`/cards/${id}/told`),
  takeBack: (id) => del(`/cards/${id}`),
};
