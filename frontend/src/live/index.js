import LiveLink from "./LiveLink.jsx";

export default {
  id: "live",
  parts: { "home.hint": LiveLink },
  privacy: [["聊聊会发到境外", "点「聊聊」以后，你的声音和原话会实时发给境外的 OpenAI，由它听和回答；要记事时，转写出来的话会发给境外的 Anthropic，由 Claude 挑出那件事。挂断就停。inflow 不存录音和对话，只存记进清单的事。"]],
};
