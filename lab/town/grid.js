// 不规则四边形网格（Townscaper 那种）：六边形里铺满三角形，随机两两并成四边形，再一分为四，最后松弛。
// 步骤取自 BorisTheBrave/sylves 56bcc5e 的 TownscaperGrid.cs、MeshDataOperations.cs（RandomPairing、Relax）、ConwayOperators.cs（Ortho）
// （MIT，Adam Newgas，全文见 lab/licenses/sylves.txt）。
// 改动：由 C# 改写成 JS；只做一整块；松弛时除了向邻居靠拢，还把每一格往正方形拉，房子才放得正。
//
// 返回 { points: [[x, y]…], cells: [[a, b, c, d]…]（逆时针）}，一格的边长约为 1。
export function townGrid(radius, random) {
  const points = [];
  const index = new Map();
  const at = (x, y) => {
    const key = `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
    if (!index.has(key)) index.set(key, points.push([x, y]) - 1);
    return index.get(key);
  };
  const SIDE = 2;
  const corner = (q, r) => at((q + r / 2) * SIDE, r * SIDE * Math.sqrt(0.75));
  const inside = (q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= radius;
  const triangles = [];
  for (let q = -radius; q <= radius; q++)
    for (let r = -radius; r <= radius; r++) {
      if (inside(q, r) && inside(q + 1, r) && inside(q, r + 1)) triangles.push([corner(q, r), corner(q + 1, r), corner(q, r + 1)]);
      if (inside(q + 1, r) && inside(q + 1, r + 1) && inside(q, r + 1)) triangles.push([corner(q + 1, r), corner(q + 1, r + 1), corner(q, r + 1)]);
    }

  // 随机两两并成四边形，落单的留着三角形
  const edges = new Map();
  const edge = (a, b) => (a < b ? a * 1e5 + b : b * 1e5 + a);
  triangles.forEach((t, i) => t.forEach((a, k) => {
    const key = edge(a, t[(k + 1) % 3]);
    edges.set(key, [...(edges.get(key) ?? []), i]);
  }));
  const free = new Set(triangles.keys());
  const faces = [];
  for (const i of shuffle([...triangles.keys()], random)) {
    if (!free.delete(i)) continue;
    const t = triangles[i];
    const k = shuffle([0, 1, 2], random).find((k) => edges.get(edge(t[k], t[(k + 1) % 3])).some((j) => free.has(j)));
    if (k === undefined) {
      faces.push(t);
      continue;
    }
    const [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]];
    const j = edges.get(edge(a, b)).find((j) => free.has(j));
    free.delete(j);
    faces.push([a, triangles[j].find((p) => p !== a && p !== b), b, c]);
  }

  // 每个面从中心和各边中点切开，全都变成四边形
  const middle = (ids) => at(...[0, 1].map((k) => ids.reduce((sum, id) => sum + points[id][k], 0) / ids.length));
  const cells = faces.flatMap((face) => {
    const center = middle(face);
    return face.map((a, k) => [a, middle([a, face[(k + 1) % face.length]]), center, middle([face.at(k - 1), a])]);
  });
  relax(points, cells);
  return { points, cells };
}

function relax(points, cells) {
  for (let round = 0; round < 70; round++) {
    const pull = points.map(() => [0, 0, 0]);
    for (const cell of cells) {
      const [cx, cy] = center(points, cell);
      // 四个角转到同一个方向再平均，得到离它最近的正方形
      let [u, v] = [0, 0];
      cell.forEach((id, k) => {
        const [x, y] = [points[id][0] - cx, points[id][1] - cy];
        const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][k];
        u += x * c + y * s;
        v += y * c - x * s;
      });
      const long = Math.hypot(u, v) || 1;
      const fit = 0.71 / long; // 边长 1 的正方形，中心到角
      cell.forEach((id, k) => {
        const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][k];
        pull[id][0] += cx + (u * c - v * s) * fit;
        pull[id][1] += cy + (v * c + u * s) * fit;
        pull[id][2]++;
      });
    }
    points.forEach((p, i) => {
      const [x, y, n] = pull[i];
      p[0] += (x / n - p[0]) * 0.5;
      p[1] += (y / n - p[1]) * 0.5;
    });
  }
}

export const center = (points, ids) => [0, 1].map((k) => ids.reduce((sum, id) => sum + points[id][k], 0) / ids.length);

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
