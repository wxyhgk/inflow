// 地址由各个功能自己登记。routes 是 {名字: {title, param?, required?, words?, …}}。
// 后面跟的通常是编号；写了 words 的只认这几个词。
export function toHash(path) {
  const clean = path.replace(/^#/, "");
  return `#${clean.startsWith("/") ? clean : `/${clean}`}`;
}

// 返回登记的内容加上 {name, path, params}；不认识的地址返回 null。
export function parseHash(hash, routes) {
  const [name, id, ...rest] = hash.replace(/^#?\/?/, "").replace(/\/$/, "").split("/");
  const route = Object.hasOwn(routes, name) ? routes[name] : null;
  if (!route || rest.length) return null;
  const base = { ...route, name };
  if (id === undefined) return route.required ? null : { ...base, path: `/${name}`, params: {} };
  if (!route.param || !(route.words ? route.words.includes(id) : /^[1-9]\d*$/.test(id))) return null;
  return { ...base, path: `/${name}/${id}`, params: { [route.param]: route.words ? id : Number(id) } };
}
