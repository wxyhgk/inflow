// 没接通时说的那句话。后端换密钥时的报错已经是中文，直接用。
const QUOTA = ["insufficient_quota", "billing_hard_limit_reached", "billing_not_active"];

export const LOST = "断线了，看看网络。";
export const SLOW = "一直没有接通，看看网络。";

export function micProblem({ name }) {
  if (name === "NotAllowedError" || name === "SecurityError") return "麦克风没有打开，在地址栏旁边允许一下。";
  if (name === "NotFoundError") return "没有找到麦克风。";
  return "麦克风现在用不了。";
}

export function openaiProblem(status, code) {
  if (QUOTA.includes(code)) return "OpenAI 额度用完了。";
  if (code === "unsupported_country_region_territory") return "OpenAI 不支持现在这个地区。";
  if (status === 401) return "OpenAI 密钥用不了。";
  if (status === 429) return "OpenAI 现在有点忙，等一下再试。";
  return "没有接通，再试一次。";
}

// 通话中途的报错里，哪些要挂断。其它的（例如两句话抢着说）不影响继续聊。
export const isFatal = (code) => QUOTA.includes(code) || code === "rate_limit_exceeded";
