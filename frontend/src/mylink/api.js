import { api as shared, del, post } from "../lib/api.js";

export const api = {
  ...shared,
  openLink: (id, change) => post("/mylink", { id, switch: change }),
  goHome: () => del("/mylink"),
};
