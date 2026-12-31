// 模型只能提出要记什么，真正记下的是这里：走 POST /api/items，和手写的一样被检查。
// 返回 {said 告诉 AI 的结果, item 记下的事, support 要显示的求助信息}
export async function keep({ title, done }, { createItem, noted }) {
  if (noted.includes(title)) return { said: `「${title}」已经记过了` }; // 同一通里说两遍，只记一次
  noted.push(title);
  try {
    const item = await createItem({ title, status: done ? "done" : "open" });
    return { said: `记下了${done ? "一件做到的事" : "一件想做的事"}：${item.title}`, item };
  } catch (error) {
    noted.splice(noted.indexOf(title), 1);
    if (error.code === "support_notice") return { support: error.message };
    return { said: `「${title}」没有记上：${error.message}` };
  }
}
