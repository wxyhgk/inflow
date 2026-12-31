import { api as shared, get, post, put } from "../lib/api.js";

export const api = {
  ...shared,
  connection: (id) => get(`/connections/${id}`),
  simulateConnection: (id, accept) => post(`/connections/${id}/simulate-response`, { accept }),
  answerConnection: (id, accept) => post(`/connections/${id}/respond`, { accept }),
  closeConnection: (id) => post(`/connections/${id}/close`),
  messages: (id) => get(`/connections/${id}/messages`),
  sendMessage: (id, body) => post(`/connections/${id}/messages`, { body }),
  deepLink: (connectionId) => get(`/connections/${connectionId}/deep-link`),
  inviteDeep: (connectionId) => post(`/connections/${connectionId}/deep-link`),
  simulateDeep: (id, accept) => post(`/deep-links/${id}/simulate-response`, { accept }),
  respondDeep: (id, accept) => post(`/deep-links/${id}/respond`, { accept }),
  answerDeep: (id, answer) => post(`/deep-links/${id}/answers`, { answer }),
  firstStep: (id, text) => put(`/deep-links/${id}/first-step`, { text }),
  endDeep: (id) => post(`/deep-links/${id}/end`),
};
