import { api as shared, post } from "../lib/api.js";

export const api = {
  ...shared,
  start: (kind, people, name = "") => post("/bonds", { kind, people, name }),
  invite: (id, person) => post(`/bonds/${id}/invite`, { person }),
  answer: async (id, accept) => (await post(`/bonds/${id}/answer`, { accept })).bond,
  leave: async (id, hideMine) => (await post(`/bonds/${id}/leave`, { hide_mine: hideMine })).bond,
  putAway: (id, on) => post(`/bonds/${id}/put-away`, { on }),
  hide: (id, item, on) => post(`/bonds/${id}/items/${item}/hidden`, { on }),
};
