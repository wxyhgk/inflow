// 说几轮就收尾。最后一轮请 AI 只用一句话送人出门，不再提问。
export const ROUNDS = 4;
const LAST = "\n（说完这句我就要走了。请只用一句陈述句收尾，劝我去做，不要再提问。）";

// lines: [{role, content}]，已经说完的往来
export const isLast = (lines) => lines.filter((l) => l.role === "user").length >= ROUNDS - 1;
export const asked = (text, last) => (last ? text + LAST : text);

// 小模型偶尔还是会问：收尾时把问句去掉。
export const withoutQuestions = (text) => (text.match(/[^。！？!?]+[。！？!?]*/g) ?? []).filter((s) => !/[？?]/.test(s)).join("").trim();
