# workflow.md — 每一步的完整命令与验收标准

环境：Node 22（`export PATH=$HOME/.nvm/versions/node/v22.12.0/bin:$PATH`）、ffmpeg、jq、edge-tts（`~/.local/bin/edge-tts`，7.x，需要词级时间戳）。macOS 上渲染用系统 Chrome（Playwright `channel:'chrome'`）；Playwright 缺录屏 ffmpeg 时 `render-video` 会自动从 CDN 补。

## 1. 素材

- 课程页用上游仓库的 `download-html.js` 下载进 `outputs/`，`html2md.js` 转 Markdown 通读。
- 事实核对以课程页为准：行号、数字、代码原样保留，口播只改「说法」不改「事实」。
- 符号要照顾 TTS：`kill -9` 说成「被强杀」，`--patch` 说成「命令行的 patch」；屏幕文字仍显示原形。
- 语速预算：晓晓实测 **4.3 个字母数字字符/秒**。13 分钟 ≈ 3,400 字。每步 15–30s 最舒服。

## 2. 口播（narrations.ts）

- 每章一个目录 `src/chapters/NN-<id>/`：`narrations.ts`（口播数组）、`scenes.ts`（分镜）、`<Name>.tsx`（章节组件）。
- 一个字符串 = 一步 = 一个画面。标点：`。`收句、半角 `,` 停顿、不用 `？`。
- 注册进 `src/registry/chapters.ts`（id、标题、narrations、scenes、Component）。
- 改了文本 → 重跑 `npm run extract-narrations`；单步重合成：`bash scripts/tts.sh --force --only loop/7`。
- **拆分步骤**：其后所有 `public/audio/<ch>/<N>.mp3` 和 `index.json` 的键要整体 +1 改名，空出的步号重新合成。

## 3. TTS 与词级时间戳

`bash scripts/tts.sh`（可 `--force` / `--only <ch>/<n>`）：
- voice `zh-CN-XiaoxiaoNeural`，`boundary="WordBoundary"`。
- 产物：`public/audio/<ch>/<N>.mp3` + `public/audio/index.json`（每步 `{dur, words:[[起,长,"词"],…]}`）。
- 每段校验：边界文本归一化后必须与口播逐字相等；不等的段不带 words（页面退回按字数估）并在日志告警。
- `scripts/tts.sh` 从 edge-tts 启动器的 shebang 找解释器，不写死路径。

## 4. 分镜（scenes.ts）

见 `storyboard.md`。cue 一律 `on: "关键词"`（TTS 词级时间戳解析），`lead` 平移、`nth` 指定第几次出现。React 手写场景用 `useCues(["关键词"])` 布尔数组。

## 5. QA（三道闸）

```sh
npm run check-jsx                        # oxc 解析所有 tsx（比 tsc 严）
npx tsc --noEmit -p tsconfig.app.json
npx vite --port 5174 --strictPort &
node scripts/audit-overflow.mjs          # React 场景溢出 + unresolved/dropped cue + 页面报错
node scripts/shoot.mjs --from 0 --to 37 --rel 0.1,0.5,0.92 --verbose   # 逐步抽帧 + 打印 cue 时刻
```
- `--verbose` 打出每步解析后的 cue 时间（`kind@秒`），逐条对着口播念一遍节奏。
- 抽帧拼联络表看版面；**字号可读性必须看原尺寸帧**（缩略图会骗人）。
- 修完只重抽受影响的步（`--from a --to b`）。

## 6. 渲染

```sh
PRESENTATION_MAX_STEPS=5 node scripts/render-video.mjs    # 试录 5 步 → render/_test-epN.mp4
node scripts/render-video.mjs                             # 全片 → render/ep-N.mp4（断点续渲）
node scripts/render-cover.mjs                             # render/cover.png
node scripts/render-published.mjs                         # render/EPN-final.mp4（封面+正片+淡出）
```
细节与排障见 `rendering.md`。全片约 6–10 分钟（M2、3 路并行）。

## 7. 发布

- `npm run export-script` → `../script.md`（从工程数据导出，含每步画面与 cue 时机；不要手改）。
- 手写 `../article.md`（正文稿）、`../outline.md`（内容地图）、`../publish.md`（标题/简介/时间轴/标签/置顶评论）。
- 时间轴用 audio index 推算，发布前用播放器抽查核对。
- **视频内不放自带推广**（B 站审核会拒）。频道信息只出现在视频简介与置顶评论。
