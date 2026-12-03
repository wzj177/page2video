---
name: page2video
description: 把在线课程页 / 讲义页转成带旁白与动画的科普视频（1080p mp4）。关键词驱动的分镜、词级时间戳 TTS、确定性逐帧渲染（音画逐帧对齐）、动画片头与封面。当用户要做新一期视频、复刻已有系列、把讲义/文章做成视频，或问到 page2video / ep-NN 管线时使用。
---

# page2video — 课程页 → 动画解说视频

把一组 HTML 课程页变成一集 10–14 分钟的解说视频：晓晓旁白 + 引擎动画 + 源码取证拼贴 + 动画片头，音画逐帧对齐，一条命令出发布版。

## 什么时候用

- 「做下一期」「复刻这个系列」——已有系列（`videos/ep-NN`）按固定流程追加
- 「把这篇/这章做成视频」——从零 scaffold 一套新工程
- 修某一集的口播/画面/音频并重渲

## 七步流水线

```sh
# 0. 起新集（从模板，见 scripts/new-episode.sh）或进入已有 videos/ep-NN/presentation
# 1. 口播 = 单一事实源：每章 src/chapters/NN-id/narrations.ts，一个字符串 = 一步
# 2. 分镜 = scenes.ts：cue 写 on: "关键词"，不写死时间
npm run extract-narrations        # → audio-segments.json
# 3. 旁白 + 词级时间戳（约 4.3 字/秒，13 分钟 ≈ 3400 字）
bash scripts/tts.sh               # → public/audio/<ch>/<N>.mp3 + index.json
# 4. 画面：引擎片段（6 种语法 + x_title 片头）或 React 手写（useCues）
# 5. QA
npm run check-jsx && npx tsc --noEmit -p tsconfig.app.json
npx vite --port 5174 --strictPort &
node scripts/audit-overflow.mjs                    # 溢出 + 关键词对位
node scripts/shoot.mjs --from 0 --to N --rel 0.1,0.5,0.92 --verbose   # 抽帧
# 6. 渲染（先试录再全片！）
PRESENTATION_MAX_STEPS=5 node scripts/render-video.mjs
node scripts/render-video.mjs                       # → render/ep-<num>.mp4
node scripts/cover-shot.mjs                        # → render/cover.png（x_cover 插画；HTML 排版版用 render-cover.mjs）
node scripts/render-published.mjs                   # → render/EP<num>-final.mp4
# 7. 发布
npm run export-script                               # → ../script.md（不要手改）
```

## 单一事实源与配置

| 文件 | 作用 |
|---|---|
| `src/chapters/*/narrations.ts` | 口播，一字 = 一画面节奏。改口播只改这里 |
| `src/chapters/*/scenes.ts` | 分镜：每步一个引擎片段（语法 + cue） |
| `ep.json` | 本集唯一配置：`{num, slug, title}`，所有脚本读它 |
| `public/audio/index.json` | 每步 mp3 时长 + 词级时间戳（tts 脚本产物，勿手改） |
| `render/cover.html` | 封面（截图成 cover.png，B 站投稿封面） |

## 设计规范：「夜空印刷」（本 skill 的默认视觉体系）

所有集数共用一套视觉语言——**舞台是深夜印刷品，正文交给引擎语法自带的颜色**：

- **壳层与页边**：深夜靛蓝。`--shell #10142c`（最外底）、`--surface #1a2040`（舞台面）、面板 `#22294e / #2a3158`；全部定义在 `src/styles/tokens.css`，React 场景只引用变量，改主题一处生效
- **文字**：奶油色 `#f2ead8`；强调色橙 `#ff7a4d`；分隔线 `rgba(242,234,216,.16)`
- **质感**：颗粒以 `screen` 混合（`--surface-pattern-blend`，夜空 0.12）叠在画面上，纸感改为夜噪
- **片头与封面同一体系**：`x_title` 默认 dark（深靛渐变 + 奶油文字 + 星点），`x_cover` 夜空插画封面——「封面是夜，片头也是夜」；传 `data.light = true` 才退回米色纸面
- **引擎语法片段不改造**：y1/y3/y5/t1/t2/t3/y2 各自保留内在配色（黄底大字、白板、星图……），夜空只出现在壳层页边与转场底色，形成「夜幕上贴版画」的层次
- 封面截图走 `?cover=1` + `scripts/cover-shot.mjs`（见 `references/cover-and-title.md`，含 AI 生成插画的替代路径）

## 硬红线（违反必返工）

1. **禁用 Playwright `recordVideo`**：按固定 25fps 计时，持续动画下时间轴漂移（实测 75s 短 4.7s，13 分钟漂约 50s）。渲染器已改为确定性逐帧 + 抓帧重排，见 `references/rendering.md`。
2. **先试录再全片**：`PRESENTATION_MAX_STEPS=5` 出 `_test-epN.mp4`，核对换步时刻 = 音频累计时长。
3. **改口播/分镜后必须**：重跑 `extract-narrations`；若某步文本变了，重合成那步（`tts.sh --force --only <ch>/<n>`），否则词级时间戳是旧的，cue 全偏。
4. **oxc 比 tsc 严**：JSX 文本里的裸 `}`、逗号开头、相邻顶层元素 tsc 不报、vite 直接挂。提交前跑 `npm run check-jsx`。

## 高频坑（全部真实踩过）

- cue 关键词按顺序向后找：同一个词挂两条 cue，第二条要 `nth: 0`
- y2 拼贴的 `highlight` 只认「最近入场的素材」：线索卡排在 highlight 之后
- y5 换页在下一页 `at` 前 0.3s 开始擦：`at: 0.1` 等于没给标题页；口播先垫半句
- y3 白板的圈要等字写完：highlight 加 `lead`
- 拆分/插入步骤后，后面音频文件与 index 的键要整体改名（按 `<ch>/<N>.mp3` 命名）
- 缩略联络表看版面，字号可读性只看原尺寸帧

## 目录

- `templates/presentation/` — 完整 Vite 工程模板（含引擎、示例章、脚本）
- `references/workflow.md` — 每步的完整命令与验收标准
- `references/storyboard.md` — 语法选择表、cue 契约、素材工具
- `references/rendering.md` — 确定性渲染架构与排障
- `references/cover-and-title.md` — 片头 x_title 的数据契约与封面设计语言
- `scripts/new-episode.sh` — scaffold 新集
