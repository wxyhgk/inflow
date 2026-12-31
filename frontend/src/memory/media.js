export const MAX_BYTES = 200 * 1024 * 1024;

export const day = (date) => date?.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, "$1 年 $2 月 $3 日");

// 来源链接来自数据，只认网页地址
export const isWeb = (url) => /^https?:\/\//i.test(url ?? "");
