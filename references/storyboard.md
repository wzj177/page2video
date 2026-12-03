# storyboard.md — 语法选择、cue 契约、素材工具

## 语法速查（public/engine/clips/）

| 语法 | 用在 | 精髓 | 别用 |
|---|---|---|---|
| `y5_kinetic_type` 动态文字 | 标题/金句/清单/数字 | 主词砸入、色带换页、进度轨 | 要坐标系的数字 |
| `y3_whiteboard` 白板 | 推理链、步骤、五步决策 | 说一句写一句，圈重点收尾 | 一次整屏切换 |
| `y1_kurzgesagt` 星图 | 组成、层级、系统地图 | 中心星球+卫星节点，highlight 推近 | 有真实截图 |
| `y2_vox` 拼贴取证 | 源码快照、证据 | 滑入→荧光笔→红圈→推近 | 没有真实材料 |
| `t1_3b1b` 公式 | 公式、判定、Transform | 上一概念直接变成下一个 | 纯清单 |
| `t2_keynote` 发布会 | 产品/卖点/参数 | 玻璃卡一屏一事 | 需要证据感 |
| `x_title` 片头（本技能扩展） | 每集第 0 步 | 杂志封面动画，见 cover-and-title.md | — |

一段里不混语法。3–8s 的片段放 2–5 个 cue。

## cue 契约

```ts
{ on: "关键词", lead?: -0.3, nth?: 0, kind, text?, sub?, data?, image?, dur? }
// on 解析成秒：TTS 词级时间戳里该词的起点 + lead。不给 on 则 at 为绝对秒。
```
- **顺序查找**：从上一个 cue 的关键词之后开始找。同一关键词挂两条 cue → 第二条 `nth: 0`。
- 关键词归一化后只留汉字与 ASCII 字母数字（小写）：`turn/end`、`--patch`、`Model-visible` 都能对上，但会被 TTS 分词的词要选不会断开的写法。
- 解析失败回退上一个 cue 位置并告警（audit 与 shoot 都会打印 `unresolved`）。
- **y2**：`highlight` 只作用于「最近入场的素材」，线索卡（point）排在 highlight 之后；rect 用 `scripts/render-snippets.mjs` 生成的实测坐标（`src/registry/snippetRects.ts`），不要目测。
- **y5**：换页色带在下一页 at 前 0.3s 开始擦；`at: 0.1` 等于没有标题页。清单页 ≥2 个 point 自动出现进度轨。
- **y3**：字按 cue 间隔自动提速写完；圈/下划线要用 `lead` 等最后一行写完（+0.9s 左右）。
- **t1**：第二条 equation 是从第一条 Transform 过去——把式子拆成多条，念到哪个符号哪条出现。

## 源码快照工具

`node scripts/render-snippets.mjs`：把 `SNIPPETS`（name/caption/lines/highlights）排成暖白纸底的等宽快照图（长行在空格处折行，不改字符），输出 `public/img/<name>.png` + 高亮框坐标 `src/registry/snippetRects.ts`。每行 ≤45 列，2 倍图，画面里代码字才够大。

## React 手写场景

`useCues(["关键词A", "关键词B"])` 返回布尔数组，配 `<R on={..} kind="rv|pop|drop" delay={ms}>` 做出入场；样式在 `src/styles/scenes.css`。适合：对比图、流程图、结束卡。逐帧确定性渲染只适用于引擎片段；手写场景走实时抓帧（见 rendering.md），所以别在纯装饰页用它。

## 口播 ↔ 画面节奏

- 一步 15–30s。前 1–2s 留给标题/上一页余韵，别在 0.1s 放第一张卡。
- 关键数字用 `number` cue（自动滚动，at = 落定时刻，提前 0.7–0.9s 起滚）。
- 每章最后一步是「落点」（金句/小结），下一章第一步是新标题。
