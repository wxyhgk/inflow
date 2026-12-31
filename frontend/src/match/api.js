import { api as shared, get, post, put, query } from "../lib/api.js";

export const api = {
  ...shared,
  matchProfiles: () => get("/matches/profiles"),
  saveProfile: ({ exploration_id, share_note, active }) =>
    put("/matches/profile", { exploration_id, share_note, active }),
  matches: (explorationId) => get(`/matches${query({ exploration_id: explorationId })}`),
  connect: (b) => post("/connections", b),
};
