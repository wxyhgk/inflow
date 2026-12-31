import { useSyncExternalStore } from "react";
import { useAction } from "../lib/action.js";
import { api } from "./api.js";
import { merged } from "./cards.js";

// 按钮散在好几个页面里，名片只由 Host 读一次，放在这里大家看。
//   mine、people、error  接口给的
//   writing  正要和谁换，先写自己的一句
//   showing  正摆在眼前的那张：{id, play 要不要演一遍}
//   asked    顶上正弹着的是谁
const NOTHING = { mine: null, people: null, error: null, writing: null, showing: null, asked: null };
let now = NOTHING;
const listeners = new Set();

export function set(change) {
  now = { ...now, ...change };
  listeners.forEach((run) => run());
}
export const clear = () => set(NOTHING);

const subscribe = (run) => {
  listeners.add(run);
  return () => listeners.delete(run);
};
export const useCards = () => useSyncExternalStore(subscribe, () => now);

// 和一个人交换。第一次先写自己的一句。
export function useSwap(user) {
  const { mine } = useCards();
  const { busy, error, run } = useAction();
  const offer = (text, onDone) =>
    run("offer", () => api.offer(user.id, text), (entry) => {
      set({ people: merged(now.people ?? [], entry) });
      onDone?.(entry);
    });
  return {
    busy,
    error,
    offer,
    start: () => (mine?.text == null ? set({ writing: user }) : offer()),
    refuse: () => run("refuse", () => api.refuse(user.id)),
    takeBack: () => run("back", () => api.takeBack(user.id)),
  };
}
