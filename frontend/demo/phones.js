// 点开一个关系演示：同一页里摆两三台「手机」，各是一个人，当场拼在一起。
import "./phones.css";

const SEATS = { couple: 2, family: 3, friends: 3, five: 2, rogue: 2 };
const SIZE = { width: 390, height: 780 };
const kindOf = (hash) => hash.match(/^#\/show\/(couple|family|friends|five|rogue)$/)?.[1];

if (window.parent !== window) {
  // 小窗之间共用一份 sessionStorage，各记各的
  const own = `${window.name}.`;
  for (const act of ["getItem", "setItem", "removeItem"]) {
    const before = Storage.prototype[act];
    Storage.prototype[act] = function (key, ...rest) {
      return before.call(this, this === window.sessionStorage ? own + key : key, ...rest);
    };
  }
  window.addEventListener("hashchange", (event) => {
    if (kindOf(location.hash)) return;
    event.stopImmediatePropagation();
    window.parent.dispatchEvent(new CustomEvent("phones-leave"));
  });
} else {
  let table = null;
  let round = 0;
  const leave = () => {
    table?.remove();
    table = null;
  };
  const open = (kind) => {
    leave();
    round += 1;
    table = document.createElement("div");
    table.className = "phones";
    const row = table.appendChild(document.createElement("div"));
    row.className = "phones-row";
    for (let seat = 0; seat < SEATS[kind]; seat++) {
      const box = row.appendChild(document.createElement("div"));
      const frame = box.appendChild(document.createElement("iframe"));
      Object.assign(frame, { name: `seat${round}-${seat}`, title: `第 ${seat + 1} 台手机`, width: SIZE.width, height: SIZE.height });
      setTimeout(() => (frame.src = `${location.pathname}?seat=${seat}#/show/${kind}`), seat * 900); // 一台一台进来
    }
    const back = table.appendChild(document.createElement("button"));
    Object.assign(back, { type: "button", className: "phones-back", textContent: "返回", onclick: leave });
    document.body.append(table);
    const fit = () => {
      if (!table) return window.removeEventListener("resize", fit);
      const scale = Math.min(1, (innerWidth - 24) / (SIZE.width * SEATS[kind]), (innerHeight - 96) / SIZE.height);
      return row.style.setProperty("--fit", scale);
    };
    fit();
    window.addEventListener("resize", fit);
    back.focus();
  };
  window.addEventListener("phones-leave", leave);
  window.addEventListener("hashchange", (event) => {
    const kind = kindOf(location.hash);
    if (!kind) return leave();
    event.stopImmediatePropagation();
    history.replaceState(null, "", event.oldURL);
    return open(kind);
  });
  const first = kindOf(location.hash);
  if (first) {
    history.replaceState(null, "", "#/shows");
    open(first);
  }
}
