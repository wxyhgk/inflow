import { api as shared, post } from "../lib/api.js";

export const api = {
  ...shared,
  answerExploration: (id, step, answer) => post(`/explorations/${id}/answers`, { step, answer }),
  confirmExploration: (id, { need_key, statement }) =>
    post(`/explorations/${id}/confirm`, { need_key, statement }),
  abandonExploration: (id) => post(`/explorations/${id}/abandon`),
};
