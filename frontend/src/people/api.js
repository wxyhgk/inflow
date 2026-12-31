import { api as shared, get, post } from "../lib/api.js";

export const api = {
  ...shared,
  beforeJoining: () => get("/join"),
  join: (name) => post("/join", { name }),
  hello: (id, message) => post(`/nearby/${id}/hello`, { message }),
};
