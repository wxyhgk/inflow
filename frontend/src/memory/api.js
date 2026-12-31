import { api as shared, del, post, query } from "../lib/api.js";

export const api = {
  ...shared,
  // file 是浏览器的 File，原样作为请求体
  addMedia: (itemId, file, caption) => post(`/items/${itemId}/media${query({ caption })}`, file),
  deleteMedia: (id) => del(`/media/${id}`),
};
