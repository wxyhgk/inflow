// 空间殖民：空间里撒满「养分」，每一处拉着离它最近的枝头生长，枝头够着了就把它吃掉。
// 按 Runions、Lane、Prusinkiewicz（2007）《Modeling Trees with a Space Colonization Algorithm》自己写的，没有抄别人的代码。
//   start  [{x, y, birth}…]  最初的枝头，birth 是它什么时候开始能长（0..1）
//   foods  [{x, y}…]
// 返回 {nodes, grow}：grow(now) 长到 now（0..1）为止，每帧只算新的一两轮，不会卡一下。
// nodes 是 [{x, y, parent, birth}…]，只会往后添；前面几个就是 start（parent 为 -1）。
export function colonize(start, foods, { step, sight, kill, rounds, most }) {
  const nodes = start.map((n) => ({ ...n, parent: -1 }));
  const asleep = new Set(start.keys());
  const pullX = new Float32Array(most);
  const pullY = new Float32Array(most);
  // 每处养分记着离它最近的枝头，每轮只和新长出来的比，不必从头找
  let hungry = foods.map(({ x, y }) => ({ x, y, near: -1, far: sight }));
  let fresh = [];
  let round = 0;

  function turn(now) {
    for (const index of asleep) {
      if (nodes[index].birth > now) continue;
      asleep.delete(index);
      fresh.push(index);
    }
    for (const index of fresh) {
      const { x, y } = nodes[index];
      for (const food of hungry) {
        const dx = x - food.x;
        const dy = y - food.y;
        if (dx > food.far || dx < -food.far || dy > food.far || dy < -food.far) continue;
        const far = Math.sqrt(dx * dx + dy * dy);
        if (far >= food.far) continue;
        food.near = index;
        food.far = far;
      }
    }
    hungry = hungry.filter((food) => food.far >= kill);
    const pulled = new Set();
    for (const { x, y, near, far } of hungry) {
      if (near < 0) continue;
      if (!pulled.has(near)) {
        pulled.add(near);
        pullX[near] = pullY[near] = 0;
      }
      pullX[near] += (x - nodes[near].x) / far;
      pullY[near] += (y - nodes[near].y) / far;
    }
    fresh = [];
    for (const index of pulled) {
      const length = Math.hypot(pullX[index], pullY[index]);
      if (length < 0.05 || nodes.length >= most) continue;
      const from = nodes[index];
      fresh.push(nodes.push({ x: from.x + (pullX[index] / length) * step, y: from.y + (pullY[index] / length) * step, parent: index, birth: now }) - 1);
    }
  }

  return {
    nodes,
    grow(now) {
      while (round < rounds && round / rounds <= now) turn(round++ / rounds);
    },
  };
}
