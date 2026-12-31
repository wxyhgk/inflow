import Ask from "./Ask.jsx";
import { ASKED } from "./calm.js";
import { PROMISE } from "./promise.js";

export default { id: "calm", parts: { "home.words": Ask }, promise: PROMISE, keeps: [ASKED] };
