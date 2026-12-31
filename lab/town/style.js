// 换风格只改这里：配色、疏密、高矮、热闹程度。网页和 iOS 用的是同一份。
export const STYLE = {
  // 房子
  paint: {
    walls: [0xfff1d6, 0xff9fb6, 0xffd566, 0x86e3b8, 0x8fcbff, 0xffb68c, 0xcbb8ff],
    roofs: [0xff6f61, 0xff8a3d, 0x4a86f0, 0x2fae7c, 0x8d63ee, 0xff5f8f, 0x2aa9b8],
    white: 0xfffaf0, ink: 0x2b2f4a, wood: 0xb9794a, stone: 0xd9d3e0, leaf: [0x43c07b, 0x2fa56b, 0x7ed36f, 0xffa9bd], pine: 0x2c9a72, trunk: 0x8d5f46,
    glass: 0xa5ddf5, water: 0x4cc9f0, gold: 0xffc928, red: 0xff5a4f, orange: 0xff8a3d, green: 0x3ccb7f, blue: 0x4bb4ff, pink: 0xff7fa0, warm: 0xffd98a, brick: 0xe07a5f,
  },
  hues: [0, 0, -26, 26, 150, 205, -70], // 同一类的房子，整体色相可以转多少度
  tall: [0.86, 1.3], // 高矮的范围
  lit: 0.62, // 夜里几成窗亮着

  // 地
  grass: [0x78cc6e, 0xa8e378],
  sand: [0xffd999, 0xffebbd],
  deep: 0x298cbd,
  water: { day: [0x66e6e6, 0x2994eb, 0x2b70e0], night: [0x1f80c7, 0x173085, 0x1a1f61] }, // 岸边、近海、远海
  road: 0xf6e6cb,

  // 疏密
  gap: 0.075, // 岛：房子离路边多远
  green: 0.3, // 岛：多大的机会空一块地种树
  apart: 2, // 星球：两块大陆之间的海有多宽（邻居间距的倍数）
  spread: 1.16, // 星球：两件事隔多远
  trees: 1, // 树的多少，0 到 1

  // 热闹
  people: 0.12, // 每件事带来几个人
  crowd: 26, // 最多几个人
  clouds: 4,
};
