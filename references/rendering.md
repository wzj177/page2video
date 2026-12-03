# rendering.md — 确定性渲染：架构、参数、排障

## 为什么不用 Playwright recordVideo

它按固定 25fps 给时间戳、来一帧记一帧。画面帧供给不足 25fps 时，视频时间轴比真实时间慢：EP28 实测 75s 短 4.7s，13 分钟会漂约 50s。EP27 没事只是因为画面基本静止。

## 现在的架构（scripts/render-video.mjs）

两类画面分开处理，全部落在一个 **30fps 音频网格**上（边界 = round(累计音频时长×30)，误差不跨步累积）：

1. **引擎片段**（画面是时间的纯函数）：页面挂 `window.__clipFrame(τ)`，脚本按 `τ=(帧号+0.5)/30` 逐帧取 JPEG（页面内合成：壳色+舞台投影底图 → 片段画布 → 纸纹颗粒 multiply，见 `src/engine/composite.ts`）。静态底图预渲染，约 25–50 帧/s/页，**3 路并行**（`PRESENTATION_WORKERS`，默认 3）。
2. **实时抓帧**（React 手写 + y2 拼贴，见 `src/components/Clip.tsx` 的 `CAPTURE_GRAMMARS`）：CDP `Page.captureScreenshot`，每帧记页面时钟时间戳，之后重排到网格（取不晚于该帧时刻的最近一帧）。每步从挂载起抓到「时长+0.2s」，末尾自然定格。

每步单独编码 `render/seg/NN.mp4`（veryfast crf17，BT.601→BT.709 色彩转换在 `-vf` 里做），最后 concat + 混音（apad 补齐到视频长）。`render/EPN-final.mp4` = 封面 2.5s + 正片（片头裁剪读 `render/content-start.txt`）+ 尾部 1s 淡出。

## 参数

| 变量 | 作用 |
|---|---|
| `PRESENTATION_MAX_STEPS=5` | 只录前 5 步 → `_test-epN.mp4`（不写 content-start，不覆盖成片） |
| `PRESENTATION_WORKERS=3` | 片段并行页面数 |
| `PRESENTATION_ONLY=14,15` | 只渲这些步号（调试） |
| `PRESENTATION_FORCE=1` | 忽略已有分段全部重渲 |

断点续渲：分段已存在且帧数/分辨率合格则跳过。改了某步的画面后 `rm render/seg/<NN>.mp4` 再跑。

## 验收

- 试录：换步画面跳变时刻（`ffmpeg select=gt(scene,0.35)`）= 封面 2.5s + 音频累计时长 ±0.1s。
- 全片：音轨与视频时长相等；抽帧核对步边界画面。
- 颜色：引擎帧与实时截图逐像素平均差 ~3/255（JPEG 编码差异），肉眼不可分。

## 排障

- **`Video rendering requires ffmpeg binary`**：别的项目 `playwright install` 把缓存换成了它们的 revision。`render-video` 会自动从 CDN 补（`scripts/ensure-playwright-ffmpeg.mjs`）。
- **某步特别慢（<5 帧/s）**：逐帧路径对该语法不划算 → 把语法加进 `CAPTURE_GRAMMARS` 走抓帧（y2 就是这样处理的）。
- **页面崩了**：脚本记录崩溃/导航/console.error，自动换新页面重试 2 次；半截分段会删掉不污染续渲。
- **颜色发灰/偏**：检查 `-vf` 里的 `in_color_matrix=bt601:in_range=pc`（浏览器 JPEG 是 BT.601 全范围）。
