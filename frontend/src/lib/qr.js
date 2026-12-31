// 二维码：把一小段文字变成黑白格。纠错 M、字节模式，按长短选大小，最多 180 个字节，够一个带参数的网址。
// 每行：版本、每块的纠错码字数、各块的内容码字数、校正图形的位置、版本信息（7 以上才有）
const SPECS = [
  [3, 26, [44], [6, 22]],
  [5, 24, [43, 43], [6, 30]],
  [6, 16, [27, 27, 27, 27], [6, 34]],
  [7, 18, [31, 31, 31, 31], [6, 22, 38], "000111110010010100"],
  [8, 22, [38, 38, 39, 39], [6, 24, 42], "001000010110111100"],
  [9, 22, [36, 36, 36, 37, 37], [6, 26, 46], "001001101010011001"],
];
const FORMAT = "101010000010010"; // 纠错 M、掩码 0
const sum = (list) => list.reduce((a, b) => a + b, 0);

// GF(256) 的乘法
function times(a, b) {
  let out = 0;
  for (; b; b >>= 1) {
    if (b & 1) out ^= a;
    a = (a << 1) ^ (a & 128 ? 0x11d : 0);
  }
  return out;
}

function checks(data, count) {
  let poly = [1];
  for (let i = 0, root = 1; i < count; i++, root = times(root, 2)) {
    const next = [...poly, 0];
    poly.forEach((v, k) => (next[k + 1] ^= times(v, root)));
    poly = next;
  }
  const rest = [...data, ...Array(count).fill(0)];
  data.forEach((_, i) => {
    const lead = rest[i];
    poly.forEach((v, k) => (rest[i + k] ^= times(v, lead)));
  });
  return rest.slice(data.length);
}

// 几块轮流各出一个
const weave = (blocks) => Array.from({ length: Math.max(...blocks.map((b) => b.length)) }, (_, i) => blocks.flatMap((b) => (i < b.length ? [b[i]] : []))).flat();

function codewords(bytes, count, sizes) {
  const bits = (v, n) => v.toString(2).padStart(n, "0");
  const line = `0100${bits(bytes.length, 8)}${bytes.map((b) => bits(b, 8)).join("")}0000`;
  const data = line.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let i = 0, room = sum(sizes); data.length < room; i++) data.push(i % 2 ? 0x11 : 0xec);
  let from = 0;
  const blocks = sizes.map((size) => data.slice(from, (from += size)));
  return [...weave(blocks), ...weave(blocks.map((block) => checks(block, count)))];
}

// → 一行行的 true（深）或 false（浅），四十来个字节以内是 29×29
export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const spec = SPECS.find(([, , sizes]) => bytes.length <= sum(sizes) - 2);
  if (!spec) throw new Error("网址太长，放不进二维码");
  const [version, count, sizes, marks, info] = spec;
  const size = 17 + version * 4;
  const last = size - 1;
  const grid = Array.from({ length: size }, () => Array(size).fill(null));
  const ring = (row, col, reach, dark) => {
    for (let y = -reach; y <= reach; y++)
      for (let x = -reach; x <= reach; x++)
        if (row + y >= 0 && row + y <= last && col + x >= 0 && col + x <= last) grid[row + y][col + x] = dark(Math.max(Math.abs(x), Math.abs(y)));
  };
  for (const [row, col] of [[3, 3], [3, last - 3], [last - 3, 3]]) ring(row, col, 4, (d) => d !== 2 && d !== 4);
  const [near, far] = [marks[0], marks.at(-1)];
  for (const row of marks)
    for (const col of marks)
      if (!(row === near && (col === near || col === far)) && !(row === far && col === near)) ring(row, col, 2, (d) => d !== 1);
  for (let i = 8; i < size - 8; i++) grid[6][i] = grid[i][6] = i % 2 === 0;
  [...FORMAT].forEach((bit, i) => {
    const dark = bit === "1";
    if (i < 8) grid[8][i < 6 ? i : i + 1] = dark;
    else grid[i === 8 ? 7 : 14 - i][8] = dark;
    if (i < 7) grid[last - i][8] = dark;
    else grid[8][size - 15 + i] = dark;
  });
  grid[size - 8][8] = true;
  [...(info ?? "")].reverse().forEach((bit, i) => {
    const [a, b] = [Math.floor(i / 3), size - 11 + (i % 3)];
    grid[a][b] = grid[b][a] = bit === "1";
  });

  const line = codewords(bytes, count, sizes).flatMap((v) => [...v.toString(2).padStart(8, "0")].map((b) => b === "1"));
  let next = 0;
  for (let right = last, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--; // 跳过那条竖着的定位线
    for (let step = 0; step < size; step++) {
      const row = up ? last - step : step;
      for (const col of [right, right - 1]) if (grid[row][col] === null) grid[row][col] = (line[next++] ?? false) !== ((row + col) % 2 === 0);
    }
  }
  return grid;
}
