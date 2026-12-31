import { api as shared, del, post } from "../lib/api.js";

export const api = {
  ...shared,
  leave: () => del("/me"),
  reset: () => post("/demo/reset"),
};
