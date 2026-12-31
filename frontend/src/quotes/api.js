import { get, query } from "../lib/api.js";

// seen 是这次已经看过的句子
export const quoteFor = async (item, seen = []) => (await get(`/items/${item}/quote${query({ skip: seen.join(",") })}`)).quote;

// 今年还有好些没做时，一天一句
export const quoteToday = async () => (await get("/quotes/today")).quote;
