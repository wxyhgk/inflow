# 宣传片提示词：同一道地平线

参考：Claude 官方账号的 Fable 5.2 发布片（18 秒）。开场是一个很小的人从左边走上弧形的地平线，走过顶端；后面的镜头换了很多世界，那道弧线始终在同一个位置。我们只借「一道不变的弧线」这个办法，画面和故事是自己的，提示词里不要写对方的名字。

我们的故事：同一个地球，不同的人从不同的方向出发，各走各的路，最后走到同一个地方。

## 一条直接生成（先试这个）

12 秒，16:9。模型支持更短时，用下面的分镜版。

```text
A cinematic 12-second film. One continuous idea: a single curved horizon, the edge of a small planet, stays locked in exactly the same position in the lower third of the frame in every shot. The camera never moves. Only the world on the curve changes.

0-2s: Dawn, peach sky, smooth deep-blue hill. One tiny person enters from the LEFT edge and walks up the curve toward the center.
2-4s: Match cut, same curve. Now it is a rainy city rooftop at night, soft neon reflections. A different tiny person walks in from the RIGHT edge toward the center.
4-6s: Match cut, same curve. A golden rice terrace in wind. An elderly person walks in from the LEFT, unhurried, a small lantern in hand.
6-8s: Match cut, same curve. A snowy ridge under stars. A young person walks in from the RIGHT, a small lantern in hand.
8-11s: The four worlds melt together into one planet, their colors flowing into each other like watercolor. All four tiny figures climb the curve from both sides at the same pace and arrive at the top at the same moment. They stop. Their footsteps had been out of sync; now they breathe together. Their lanterns light up one after another.
11-12s: Hold. The warm light spreads along the whole horizon, and far away on the curve many more small lights appear. Large empty sky above for a title.

Characters: East Asian, everyday clothes, seen small and from a distance, silhouettes, no visible faces. Consistent height and clothing for each person throughout.
Look: minimal composition, huge sky, fine film grain, soft light, real materials, saturated but gentle color: peach, coral, mint, electric blue, warm yellow.
Sound: four different footsteps (grass, wet stone, soil, snow), each with its own rhythm, slowly falling into one shared beat; one warm piano note when the lanterns light. No voice.
Avoid: text, logos, watermarks, faces in close-up, camera shake, zooms, extra limbs, crowds, national flags, recognizable landmarks.
```

## 分镜版（每条单独生成，再剪起来）

每条开头都先贴这段，保证弧线对得上：

```text
Locked-off static camera, 16:9. A single smooth curved horizon, like the edge of a small planet, crosses the lower third of the frame; its highest point is exactly at the center. Huge empty sky. One tiny East Asian person in everyday clothes, seen from far away as a silhouette, no visible face. Soft light, fine film grain. No text, no logo, no camera movement.
```

| # | 秒 | 接在后面的提示词 |
|---|---|---|
| 1 | 3 | `Dawn, peach sky, smooth deep-blue hill. A young woman with a backpack enters from the left edge and walks up the curve to the center. Sound: footsteps in grass.` |
| 2 | 3 | `Night rain, the curve is a wet city rooftop with coral and blue reflections. A man in a delivery jacket enters from the right edge and walks to the center. Sound: footsteps on wet stone, distant rain.` |
| 3 | 3 | `Late afternoon, the curve is a golden rice terrace in wind. An elderly man enters from the left edge, unhurried, holding a small unlit lantern. Sound: soil and wind.` |
| 4 | 3 | `Starry night, the curve is a snowy ridge. A teenager enters from the right edge holding a small unlit lantern. Sound: footsteps in snow.` |
| 5 | 5 | `The curve is one planet blended from blue hill, wet city, golden field and snow, colors flowing together like watercolor. Four tiny figures climb from both sides, two from the left and two from the right, and reach the top at the same moment. They stop side by side. Four small lanterns light up one after another. Sound: four footsteps fall into one shared beat, then one warm piano note.` |
| 6 | 3 | `Slow fade to night. The four lanterns glow at the center. Along the whole horizon, hundreds of small distant lights appear one by one. Nobody moves. Silence, soft piano decay.` |

最省事的一致性办法：先让模型出第 1 条的一张静帧，满意后把它当参考图喂给后面每一条。

## 字幕（后期加，别让模型写字）

| 画面 | 字 |
|---|---|
| 1–2 | 每个人都有一件，还没去做的事。 |
| 3–4 | 我们从不同的地方出发。 |
| 5 | 原来，你也在这条路上。 |
| 6 | 看见自己，遇见同频的人。 |

## 竖屏版

把 `16:9` 换成 `9:16`，`lower third` 换成 `lower quarter`，其余不变：天空会更大，人更小。

成片是 AI 生成的画面，发布时请注明，不要说成真实用户。
