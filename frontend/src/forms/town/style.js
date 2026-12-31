// 换风格只改这里：配色、疏密、高矮、热闹程度。地图类的形式（岛、星球）共用。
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

  // 岛上的几片地，各有各的草色。名字见 island/lands.js
  lands: {
    peak: { grass: 0x9fc6a6, rock: [0x8f8fb0, 0xb3b0cc] },
    shore: { grass: 0xffe3a6, leaf: 0x2fb887 },
    bloom: { grass: 0xffb3c6, leaf: [0xff86ab, 0xffc2d4, 0xff9dbb] },
    grove: { grass: 0xf8bd62, leaf: [0xff8a3d, 0xe9572f, 0xffc23b] },
    field: { grass: 0xa6e06c, crop: [0x46b85a, 0xffcf3d, 0x7ed36f, 0xff8a5c] },
    lane: { grass: 0xcfc4ee, roof: [0x7a5fe0, 0xe07a5f, 0x4a86f0] },
  },
  // 现代城市：玻璃的几种颜色、楼的高矮（世界单位）、屋顶上那件东西的大小、每片街区的地面
  city: {
    glass: [0x8fd3f4, 0x7fb8f0, 0xa7e3dc, 0xb9b4f2, 0xf3b7c8, 0xffd08a], frame: 0xfafcff, floor: 0.24, height: [0.7, 2.5], roof: 0.6,
    ground: [0xc5d3e6, 0xf2e5c8, 0xf3d0da, 0xf0dcb4, 0xc4e3b8, 0xd3cfe8], plain: 0xbfe0ae,
  },
  // 邻岛：scale 缩小到几成，gap 桥至少多长，slots 依次放在哪个方向（0 是画面正后方，度）
  next: { scale: 0.55, gap: 2.6, slots: [46, -46, 96, -96, 2], most: 40, arch: 0.5, wide: 0.2, plank: [0xe2b27a, 0xd29a5f], rail: { friend: 0xffffff, couple: 0xff86ab, family: 0xffb23d }, dot: { friend: 0x4bb4ff, couple: 0xff86ab, family: 0xffb23d } },
  // 地图上的字：area 一片地的字号，title 一件事的字号（宽屏、窄屏），most 最多几个字，top 顶上让出多少给导航
  sign: { fill: "#FFFFFF", on: "#FFE58A", ink: "#1B1D2A", area: [15, 12.5], title: [13, 12], most: 14, top: [72, 108] },
  stretch: 1.5, // 岛：同一类事往一个方向长得多长，1 是圆的

  // 疏密
  gap: 0.075, // 岛：房子离路边多远
  green: 0.3, // 岛：多大的机会空一块地种树
  apart: 2, // 星球：两块大陆之间的海有多宽（邻居间距的倍数）
  spread: 1.16, // 星球：两件事隔多远
  trees: 1, // 树的多少，0 到 1

  // 天上
  star: "#fff",
  drop: "#d6ecff",

  // 热闹
  people: 0.12, // 每件事带来几个人
  crowd: 26, // 最多几个人
  clouds: 4,
};
