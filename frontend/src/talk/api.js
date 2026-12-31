import { api as shared, post, stream } from "../lib/api.js";

export const api = {
  ...shared,
  talk: (text, history, onText, signal) => stream("/talk", { text, history }, onText, signal),
  // sound 是 WAV
  listen: (sound) => post("/listen", sound),
};
