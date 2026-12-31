import { api as shared, del, get, post, put } from "../lib/api.js";

export const api = {
  ...shared,
  twins: () => get("/twins"),
  myConsent: () => get("/twins/me/consent"),
  grantConsent: (b) => put("/twins/me/consent", b),
  revokeConsent: () => del("/twins/me/consent"),
  twinMessages: (ownerId) => get(`/twins/${ownerId}/messages`),
  sendTwin: (ownerId, body) => post(`/twins/${ownerId}/messages`, { body }),
  clearTwin: (ownerId) => del(`/twins/${ownerId}/messages`),
};
