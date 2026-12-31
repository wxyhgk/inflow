import { createContext, useContext } from "react";

// 功能之间不直接引用。要放进别人页面里的东西，在自己的 index.js 里写 parts: { 位置名: 组件 }，
// 那个页面用 <Slot name="位置名" /> 留好位置；没有人登记时显示 otherwise，没给就什么也不显示。
const Registered = createContext([]);
export const FeaturesProvider = Registered.Provider;
export const useFeatures = () => useContext(Registered);

export function Slot({ name, ...props }) {
  const here = useFeatures().filter(({ parts }) => parts?.[name]);
  if (!here.length) return props.otherwise ?? null;
  return here.map(({ id, parts: { [name]: Part } }) => <Part key={id} {...props} />);
}
