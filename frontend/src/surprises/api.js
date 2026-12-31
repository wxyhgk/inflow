import { api as shared, get, post } from "../lib/api.js";

const at = (bond) => `/bonds/${bond}/surprises`;

export const api = {
  ...shared,
  surprises: async (bond) => (await get(at(bond))).surprises,
  wrap: (bond) => post(at(bond)),
  open: (bond, id) => post(`${at(bond)}/${id}/open`),
};
