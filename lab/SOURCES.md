# 地图与动画算法库：来源与换法

双击就能看，不联网：`lab/index.html` 是会长大的地图，`lab/samples.html` 是动画样片。改了代码后重新打包：`node lab/build.mjs`；检查算法：`node lab/check.mjs`。

## 用上的

| 模块 | 替换正式动画里的 | 算法来源 | commit | 许可证 | 改了什么 |
|---|---|---|---|---|---|
| `acts/nebula.js` 星云 | `shatter` | [Syntopia/StrangeAttractors](https://github.com/Syntopia/StrangeAttractors) | `cf5dec2ec07f270d5456def63dbcf2158dc72dce` | MIT | 只取 Aizawa、Halvorsen、Lorenz 三组公式和参数；改成就地积分，步长改小防发散 |
| `acts/flow.js` 风 | `shatter` | [jwagner/simplex-noise.js](https://github.com/jwagner/simplex-noise.js) | `6bfff874f5f0efed6375a9bf27fbd39b3cec6b4e` | MIT | 只留 3D 噪声，去掉类型；旋度场按 Bridson 2007 论文自己写 |
| `acts/shards.js` 碎玻璃 | `shatter` + `picture` | [mapbox/delaunator](https://github.com/mapbox/delaunator) | `282a39ad4b10d863782c7bd072215c3d273b3873` | ISC | 三角剖分照用，`orient2d` 换成普通叉积，少一个依赖 |
| `acts/veins.js` 寻路 | `climb` | 自己写（Runions 等 2007，Space Colonization） | — | — | 分叉用的噪声同上，来自 simplex-noise.js |
| `acts/coral.js` 珊瑚花 | `bloom` | [adrianton3/differential-growth](https://github.com/adrianton3/differential-growth) | `b512570c8468f7fe7c97b5065f4b353033d07da8` | MIT | 力的配方照用；首尾相接成环，定长数组，固定随机源，去掉「热点」 |
| `layers/breath.js` 呼吸 | `orb` | 自己写（Clifford 吸引子，公开公式） | — | — | — |
| `forms/mycelium/` 脉络 | 新的形式 | [fogleman/physarum](https://github.com/fogleman/physarum) | `704dda780d899f2795a4c9419f2aa0b5618b5384` | MIT | 由 Go 改写成 JS；单一种群、可以喂食、碰壁掉头 |
| `town/grid.js` 岛的不规则街区 | 新的形式 | [BorisTheBrave/sylves](https://github.com/BorisTheBrave/sylves) | `56bcc5ee9e2509ef0d03f02118e4b5c549f6c8c7` | MIT | 由 C# 改写成 JS；随机并三角、再细分成四边形、往正方形松弛，换成固定随机源 |

版权声明全文在 `licenses/`，打包时也会写进两个网页和 `export/town.core.js`。搬进前端时要一起带走。

`algorithms/dust.js`（光尘）的「累加再调色」思路来自分形火焰论文（Draves & Reckase 2003），代码自己写。[brzzznko/FractalFlames](https://github.com/brzzznko/FractalFlames)（MIT，`9816aca9`）下载来读过，没有用它的代码。

地图的其余部分（岛的扩张、球面上的大陆、融球地形、形状文法、建筑、路、小人、天气、WebGL2 画法）都是自己写的，没有外部图片、模型、贴图。

核实过许可证、可以用但没用上的：redblobgames/mapgen2、mapgen4（Apache-2.0），kchapelier/wavefunctioncollapse、mewo2/terrain、jdan/isomer、t-mw/citygen（MIT）。

## 没拿的

| 项目 | 原因 |
|---|---|
| jasonwebb/2d-space-colonization-experiments、2d-differential-growth-experiments | 许可证是 CC BY-NC-SA 4.0，不能商用 |
| scottdraves/flam3、OscarSaharoy/strange-attractors | GPL |
| amandaghassaei/ReactionDiffusionShader、emptyflash/bl4st、johshoff/physarum、nicknikolov/space-colonization | 没有许可证 |
| PavelDoGreat/WebGL-Fluid-Simulation | MIT，很炫；但要单独一层 WebGL，和现在的 2D 画布接口对不上 |
| nicoptere/physarum、Domenicobrz/Physarum-experiments | 许可证可用，同样要 WebGL 或 three.js |
| watabou/TownGeneratorOS、ProbableTrain/MapGenerator（张量场路网）、phiresky/procedural-cities | GPL 或 AGPL |
| OskSta/Townscaper、magnificus/Procedural-Cities、andersource/fantasy-map | 没有许可证 |
| mxgmn/WaveFunctionCollapse | MIT，超过 20 MB；拼格子的样子也不合适 |
| anvaka/fieldplay、hughsk/boids、catdad/canvas-confetti、veltman/flubber | 许可证可用，效果和已有的重复 |

## 地图怎么搭的

| 想换什么 | 改哪里 |
|---|---|
| 配色、疏密、高矮、人和云的多少 | `town/style.js`，只有这一处 |
| 某类事的建筑 | `town/buildings.js`，名字就是 `scenes.json` 的 key |
| 认不出类别时现编的建筑 | `town/invent.js`（平面、层、屋顶、点缀） |
| 同类之间的差别 | `town/vary.js` |
| 哪类事算一面 | `town/kinds.js` |
| 怎么排 | `forms/island/layout.js`、`forms/planet/layout.js` |
| 树、路、广场、云 | `forms/*/things.js` |
| 镜头和太阳 | `forms/*/view.js` |
| 楼长出来的弹法 | `town/growth.js`、`acts/rise.js` |
| 天色、雨雪、星星 | `town/sky.js` |

一栋楼的样子只由类别、标题、编号决定；位置由种子和先后次序决定。

### 换进正式页面

1. 把 `town/`、`forms/island/`、`forms/planet/`、`acts/rise.js`、`algorithms/`、`licenses/sylves.txt`、`licenses/simplex-noise.txt` 复制过去，改引用路径，登记到 `frontend/src/forms/index.js`。
2. `HomeView.jsx` 里 `new Stage(…)` 改成 `new (form.Stage ?? Stage)(…)`，多传 `seed`（用户编号，不加年份，否则过年时整座城会重排）、`hour`、`weather`（`weatherOf(new Date())`）、`onSky`（让页面背景跟着天色走）。
3. 主题时间线里用 `rise` 换掉 `bloom`。不换也能演，只是没有那么弹。
4. 清单给每件事加 `done`：`status === "done"`。没做到的也放进来，就是亮灯的地基。
5. 清单必须按记下的先后（`id`）排，不能按完成日期排。补记一件旧事、或者一件遗憾做到了，按日期排会让后面的楼全部挪位置。

画不了 WebGL2 的设备会退回主题里的灯，位置照旧，但没有楼和地。

### 给 iOS

`export/town.core.js` 不碰浏览器，放进 JavaScriptCore 就能用，和网页出同一座城：

- `LifeTown.plan("island", items, seed)`：平面图，可以存成 JSON（地块、朝向、路线、连线）。
- `LifeTown.model("island", items, seed)`：全部三角形、每栋楼占哪一段、灯、地面。每段从 `base` 沿 `axis` 拉伸就是楼长出来。材质要设成双面。
- `items = [{ id, key, title, done }]`。

## 怎么换进正式动画

接口与 `frontend/src/stage/stage.js` 一致，样片就是用那个引擎演的。

1. 把 `lab/algorithms/` 复制到 `frontend/src/stage/algorithms/`，`lab/acts/*.js` 复制到 `frontend/src/stage/acts/`，`lab/layers/breath.js` 复制到 `frontend/src/stage/layers/`。引用路径不用改。
2. 在主题的 `tree.js` 里换掉时间线中的一项，例如 `timeline: [nebula, { act: picture, seconds: 1.8 }, seed, veins, coral]`；光球则把 `layers` 里的 `orb` 换成 `breath`。
3. 新形式：把 `lab/forms/mycelium/` 复制到 `frontend/src/forms/`，`threads.js` 里的 `../../algorithms/` 改成 `../../tree/algorithms/`，再登记到 `frontend/src/forms/index.js`。

`lab/draw.js`、`lab/layers/words.js`、`lab/forms/scatter.js` 只是转引前端的同名文件，不用搬。

要知道的差异：

- `breath` 和 `threads` 把自己的状态放在 `stage.breath`、`stage.threads` 上；换形式或主题时引擎会新建 `stage`，状态随之清空。
- `shards` 自己把画拼好，后面不要再接 `picture`。
- 五种颜色取主题的 `colors.confetti`；没有就用多巴胺五色。
- 减弱动态效果时引擎直接跳到结果，幕不会演；`breath` 和 `threads` 停成一张静止的画。
