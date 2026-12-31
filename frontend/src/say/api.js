import { api as shared, post } from "../lib/api.js";

export const api = {
  ...shared,
  say: (text) => post("/say", { text }),
};
